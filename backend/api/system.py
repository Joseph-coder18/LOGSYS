"""System health, dashboard, benchmarks, and settings routes."""
from __future__ import annotations

from collections import Counter, defaultdict
import json
from pathlib import Path
import time

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

import config
from services.session_store import list_sessions_with_verifications
from services.settings_store import get_thresholds, update_thresholds
from services.text_generation import configured_provider

router = APIRouter()

_REPO_ROOT = Path(__file__).resolve().parent.parent.parent
_EVAL_RESULTS_PATH = _REPO_ROOT / "evaluation_results.json"
_TEST_RATE_WINDOW_S = 60.0
_TEST_RATE_MAX = 10
_test_calls_by_ip: dict[str, list[float]] = defaultdict(list)


class ThresholdsUpdateRequest(BaseModel):
    cpu_percent: float | None = None
    memory_percent: float | None = None
    queue_depth: float | None = None
    error_rate: float | None = None


@router.get("/health", tags=["System"])
async def health():
    return {"status": "ok", "service": "logmind-backend"}


@router.get("/dashboard", tags=["System"])
async def dashboard_summary():
    """Aggregate KPIs and per-incident verification status in a single call."""
    rows = list_sessions_with_verifications()
    incidents = []
    origin_counts: Counter[str] = Counter()
    supported = 0
    insufficient = 0
    ambiguous = 0
    unverified = 0
    conf_scores: list[float] = []

    for meta, ver in rows:
        sid = meta["id"]
        decision = ver.get("decision") if isinstance(ver, dict) else None
        conf = ver.get("confidence_score") if isinstance(ver, dict) else None
        origin = ver.get("suspected_origin") if isinstance(ver, dict) else None
        root_cause = ver.get("root_cause") if isinstance(ver, dict) else None

        if decision == "supported":
            supported += 1
        elif decision == "insufficient_evidence":
            insufficient += 1
        elif decision == "ambiguous":
            ambiguous += 1
        else:
            unverified += 1

        if isinstance(conf, (int, float)) and conf > 0:
            conf_scores.append(float(conf))
        if origin:
            origin_counts[origin] += 1

        incidents.append({
            "id": sid,
            "name": meta.get("name", "New Incident"),
            "created_at": meta.get("created_at"),
            "files": meta.get("files", []),
            "file_count": len(meta.get("files", [])),
            "node_count": meta.get("node_count", 0),
            "edge_count": meta.get("edge_count", 0),
            "decision": decision,
            "root_cause": root_cause,
            "suspected_origin": origin,
            "confidence_score": conf,
        })

    avg_conf = round(sum(conf_scores) / len(conf_scores), 4) if conf_scores else 0.0
    return {
        "total_incidents": len(rows),
        "supported_count": supported,
        "insufficient_count": insufficient,
        "ambiguous_count": ambiguous,
        "unverified_count": unverified,
        "avg_confidence_score": avg_conf,
        "top_origins": [{"service": svc, "count": cnt} for svc, cnt in origin_counts.most_common(6)],
        "incidents": incidents,
    }


@router.get("/benchmarks", tags=["System"])
async def benchmarks_summary():
    """Return latest evaluation metrics from evaluation_results.json."""
    if not _EVAL_RESULTS_PATH.exists():
        raise HTTPException(status_code=404, detail="evaluation_results.json not found. Run backend/evaluate.py first.")
    try:
        data = json.loads(_EVAL_RESULTS_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise HTTPException(status_code=500, detail=f"Could not read evaluation results: {exc}") from exc

    return {
        "run": data.get("run", {}),
        "retrieval": data.get("retrieval", {}),
        "answers": data.get("answers", {}),
        "verifier": data.get("verifier", {}),
        "audit_and_ranking": data.get("audit_and_ranking", {}),
    }


@router.get("/settings", tags=["System"])
async def read_settings():
    """Return sanitized provider status and active playbook thresholds."""
    return {
        "providers": {
            "llm_provider": configured_provider() or "None",
            "llm_model": config.LLM_MODEL,
            "groq_configured": bool(config.GROQ_API_KEY),
            "gemini_configured": bool(config.GEMINI_API_KEY),
            "embedding_model": config.EMBEDDING_MODEL,
            "embedding_dim": config.EMBEDDING_DIM,
            "pinecone_configured": bool(config.PINECONE_API_KEY),
            "pinecone_index": config.PINECONE_INDEX_NAME,
        },
        "thresholds": get_thresholds(),
    }


@router.patch("/settings/thresholds", tags=["System"])
async def save_thresholds(payload: ThresholdsUpdateRequest):
    """Update deterministic verification playbook thresholds."""
    try:
        updated = update_thresholds(payload.model_dump(exclude_none=True))
        return {"thresholds": updated}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/settings/test", tags=["System"])
async def test_provider_connections(request: Request):
    """Run live lightweight checks against configured LLM and Pinecone Inference."""
    from services.embedder import embed_query
    from services.text_generation import generate_text

    client_ip = request.client.host if request.client else "local"
    now = time.monotonic()
    recent = [ts for ts in _test_calls_by_ip[client_ip] if now - ts < _TEST_RATE_WINDOW_S]
    if len(recent) >= _TEST_RATE_MAX:
        raise HTTPException(status_code=429, detail="Rate limit exceeded for connection tests. Try again in a minute.")
    recent.append(now)
    _test_calls_by_ip[client_ip] = recent

    results: dict[str, dict] = {}

    # 1. LLM test (Groq / fallback)
    t0 = time.perf_counter()
    if configured_provider():
        try:
            diag: dict = {}
            reply = await run_in_threadpool(
                generate_text, "Reply with: OK", 12, 10, diagnostics=diag
            )
            results["llm"] = {
                "ok": bool(reply),
                "provider": diag.get("provider_used", configured_provider()),
                "model": diag.get("model_used", config.LLM_MODEL),
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
                "detail": reply.strip()[:60],
            }
        except Exception as exc:
            results["llm"] = {
                "ok": False,
                "provider": configured_provider(),
                "model": config.LLM_MODEL,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
                "detail": str(exc)[:120],
            }
    else:
        results["llm"] = {"ok": False, "provider": "None", "model": config.LLM_MODEL, "latency_ms": 0, "detail": "No LLM key configured"}

    # 2. Pinecone Inference embedding test
    t1 = time.perf_counter()
    if config.PINECONE_API_KEY:
        try:
            vec = await run_in_threadpool(embed_query, "connection test")
            ok = len(vec) == config.EMBEDDING_DIM and any(vec)
            results["pinecone"] = {
                "ok": ok,
                "model": config.EMBEDDING_MODEL,
                "index": config.PINECONE_INDEX_NAME,
                "latency_ms": round((time.perf_counter() - t1) * 1000, 1),
                "detail": f"{len(vec)}-dim vector ready" if ok else "Zero fallback returned",
            }
        except Exception as exc:
            results["pinecone"] = {
                "ok": False,
                "model": config.EMBEDDING_MODEL,
                "index": config.PINECONE_INDEX_NAME,
                "latency_ms": round((time.perf_counter() - t1) * 1000, 1),
                "detail": str(exc)[:120],
            }
    else:
        results["pinecone"] = {"ok": False, "model": config.EMBEDDING_MODEL, "index": config.PINECONE_INDEX_NAME, "latency_ms": 0, "detail": "PINECONE_API_KEY missing"}

    return results
