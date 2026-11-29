"""
LogMind – Session Store (Phase 4A + Supabase Cloud Persistence)

Each session is a fully isolated analysis context:
  - Its own NetworkX knowledge graph  (graph.gpickle locally / session_graphs in Supabase)
  - Its own Pinecone namespace         (namespace = session_id)
  - Its own chat history               (chat_history.json locally / session_messages in Supabase)
  - Metadata persisted locally in meta.json or in Supabase `sessions`
"""
from __future__ import annotations

import json
import logging
import os
import pickle
import uuid
from datetime import datetime, timezone
from functools import wraps
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Any

import networkx as nx
from services.storage_lock import storage_lock
from services.supabase_client import (
    delete_rows,
    is_supabase_enabled,
    patch_rows,
    select_rows,
    upsert_rows,
)

logger = logging.getLogger("logmind.session_store")

# ── Storage root ──────────────────────────────────────────────────────────────
_DATA_ROOT = Path(
    os.getenv("LOGMIND_DATA_DIR")
    or ("/tmp/logmind-data" if os.getenv("VERCEL") else str(Path(__file__).parent.parent / "data"))
)
_SESSIONS_DIR = _DATA_ROOT / "sessions"
_INDEX_PATH = _SESSIONS_DIR / "index.json"


def session_graph_lock(session_id: str | None):
    """Serialize graph mutations across threads and workers without locking metadata first."""
    return storage_lock(_SESSIONS_DIR / ".locks" / f"graph-{session_id or 'global'}.lock")


def _state_locked(function):
    @wraps(function)
    def locked(*args, **kwargs):
        if is_supabase_enabled():
            return function(*args, **kwargs)
        with storage_lock(_SESSIONS_DIR / ".locks" / "state.lock"):
            return function(*args, **kwargs)
    return locked


# ── Internal helpers ──────────────────────────────────────────────────────────

def _session_dir(session_id: str) -> Path:
    return _SESSIONS_DIR / session_id


def _meta_path(session_id: str) -> Path:
    return _session_dir(session_id) / "meta.json"


def _graph_path(session_id: str) -> Path:
    return _session_dir(session_id) / "graph.gpickle"


def _chat_path(session_id: str) -> Path:
    return _session_dir(session_id) / "chat_history.json"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_meta(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "custom_named": bool(row.get("custom_named", False)),
        "created_at": str(row["created_at"]),
        "files": row.get("files") or [],
        "node_count": int(row.get("node_count") or 0),
        "edge_count": int(row.get("edge_count") or 0),
        "chat_generation": int(row.get("chat_generation") or 0),
    }


def _row_to_summary(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "created_at": str(row["created_at"]),
        "files": row.get("files") or [],
        "node_count": int(row.get("node_count") or 0),
        "edge_count": int(row.get("edge_count") or 0),
    }


def _load_index() -> list[dict]:
    """Rebuild the disposable summary index from atomically published metadata."""
    _SESSIONS_DIR.mkdir(parents=True, exist_ok=True)
    entries = []
    for path in _SESSIONS_DIR.glob("*/meta.json"):
        try:
            meta = json.loads(path.read_text(encoding="utf-8"))
            entries.append({key: meta[key] for key in ("id", "name", "created_at", "files", "node_count", "edge_count")})
        except (OSError, ValueError, KeyError):
            logger.warning("Skipping unreadable incident metadata for %s", path.parent.name)
    entries.sort(key=lambda entry: entry["created_at"], reverse=True)
    _save_index(entries)
    return entries


def _save_index(entries: list[dict]) -> None:
    _SESSIONS_DIR.mkdir(parents=True, exist_ok=True)
    _replace_json(_INDEX_PATH, entries)


def _load_meta(session_id: str) -> dict | None:
    if is_supabase_enabled():
        rows = select_rows("sessions", filters={"id": f"eq.{session_id}"})
        return _row_to_meta(rows[0]) if rows else None

    p = _meta_path(session_id)
    if not p.exists():
        return None
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return None


@_state_locked
def _save_meta(meta: dict) -> None:
    if is_supabase_enabled():
        upsert_rows(
            "sessions",
            {
                "id": meta["id"],
                "name": meta["name"],
                "custom_named": bool(meta.get("custom_named", False)),
                "created_at": meta["created_at"],
                "files": meta.get("files", []),
                "node_count": int(meta.get("node_count", 0)),
                "edge_count": int(meta.get("edge_count", 0)),
                "chat_generation": int(meta.get("chat_generation", 0)),
            },
            on_conflict="id",
        )
        return

    sid = meta["id"]
    _session_dir(sid).mkdir(parents=True, exist_ok=True)
    _replace_json(_meta_path(sid), meta)
    # Sync into index
    index = _load_index()
    summary = {
        "id": meta["id"],
        "name": meta["name"],
        "created_at": meta["created_at"],
        "files": meta.get("files", []),
        "node_count": meta.get("node_count", 0),
        "edge_count": meta.get("edge_count", 0),
    }
    index = [e for e in index if e["id"] != meta["id"]]
    index.insert(0, summary)
    _save_index(index)


# ── Public CRUD ───────────────────────────────────────────────────────────────

@_state_locked
def create_session(name: str | None = None) -> dict:
    """Create a new isolated session."""
    session_id = str(uuid.uuid4())
    now = _now_iso()
    clean_name = (name or "").strip()
    meta = {
        "id": session_id,
        "name": clean_name or "New Incident",
        "custom_named": bool(clean_name),
        "created_at": now,
        "files": [],
        "node_count": 0,
        "edge_count": 0,
        "chat_generation": 0,
    }
    _save_meta(meta)
    save_session_graph(session_id, nx.DiGraph())
    if not is_supabase_enabled():
        _replace_json(_chat_path(session_id), [])
    logger.info("Session created: %s (%s)", session_id, meta["name"])
    return meta


@_state_locked
def get_session(session_id: str) -> dict | None:
    """Return session metadata or None if not found."""
    return _load_meta(session_id)


@_state_locked
def rename_session(session_id: str, new_name: str, *, manual: bool = True) -> dict | None:
    """Rename a session and mark it custom_named when edited manually."""
    meta = _load_meta(session_id)
    if meta is None:
        return None
    cleaned = " ".join(new_name.split()).strip()[:80]
    if not cleaned:
        return meta
    meta["name"] = cleaned
    if manual:
        meta["custom_named"] = True
    _save_meta(meta)
    return meta


@_state_locked
def auto_title_session(session_id: str, candidate: str, *, force_if_auto: bool = False) -> dict | None:
    """Update session title automatically when the user hasn't manually named it."""
    meta = _load_meta(session_id)
    if meta is None or meta.get("custom_named"):
        return meta
    current = meta.get("name", "")
    if not force_if_auto and current not in ("", "New Incident") and not current.startswith("Session "):
        return meta
    cleaned = " ".join(candidate.split()).strip()
    if not cleaned:
        return meta
    if len(cleaned) > 48:
        cleaned = cleaned[:45].rstrip() + "…"
    meta["name"] = cleaned
    _save_meta(meta)
    return meta


@_state_locked
def list_sessions() -> list[dict]:
    """Return all sessions sorted newest-first."""
    if is_supabase_enabled():
        rows = select_rows("sessions", order="created_at.desc")
        return [_row_to_summary(row) for row in rows]
    return _load_index()


@_state_locked
def list_sessions_with_verifications() -> list[tuple[dict, dict | None]]:
    """Load session summaries and saved verification payloads under a single lock."""
    if is_supabase_enabled():
        session_rows = select_rows("sessions", order="created_at.desc")
        ver_rows = select_rows("session_verifications", select="session_id,data")
        ver_map = {row["session_id"]: row["data"] for row in ver_rows if isinstance(row.get("data"), dict)}
        return [(_row_to_summary(row), ver_map.get(row["id"])) for row in session_rows]

    entries = _load_index()
    out: list[tuple[dict, dict | None]] = []
    for entry in entries:
        ver = get_saved_verification(entry["id"])
        out.append((entry, ver if isinstance(ver, dict) else None))
    return out


@_state_locked
def update_session(session_id: str, **kwargs: Any) -> dict | None:
    """Update mutable fields on a session (name, files, node_count, edge_count)."""
    meta = _load_meta(session_id)
    if meta is None:
        logger.warning("update_session: session %s not found", session_id)
        return None
    for key, val in kwargs.items():
        meta[key] = val
    _save_meta(meta)
    return meta


@_state_locked
def delete_session(session_id: str) -> bool:
    """Delete a session and ALL its data (graph, chat history, metadata)."""
    if is_supabase_enabled():
        deleted = delete_rows("sessions", {"id": f"eq.{session_id}"})
        import shutil
        shutil.rmtree(_session_dir(session_id), ignore_errors=True)
        return bool(deleted)

    if _load_meta(session_id) is None:
        return False

    import shutil
    shutil.rmtree(_session_dir(session_id), ignore_errors=True)

    index = [e for e in _load_index() if e["id"] != session_id]
    _save_index(index)
    logger.info("Session deleted: %s", session_id)
    return True


# ── Graph helpers ─────────────────────────────────────────────────────────────

def get_session_graph(session_id: str) -> nx.DiGraph:
    """Load and return the NetworkX DiGraph for this session."""
    if is_supabase_enabled():
        rows = select_rows("session_graphs", filters={"session_id": f"eq.{session_id}"})
        if rows and isinstance(rows[0].get("graph_json"), dict):
            try:
                return nx.node_link_graph(rows[0]["graph_json"], directed=True, edges="links")
            except TypeError:
                return nx.node_link_graph(rows[0]["graph_json"], directed=True)
            except Exception as exc:
                logger.warning("Could not parse Supabase graph %s: %s", session_id, exc)
        return nx.DiGraph()

    p = _graph_path(session_id)
    if p.exists():
        try:
            with open(p, "rb") as fh:
                return pickle.load(fh)
        except Exception as exc:
            logger.warning("Could not load session graph %s: %s", session_id, exc)
    return nx.DiGraph()


@_state_locked
def save_session_graph(session_id: str, graph: nx.DiGraph) -> None:
    """Persist the graph for a session and sync node/edge counts to meta."""
    edge_count = sum(len(attrs.get("temporal_relations") or {"rel": None}) for _, _, attrs in graph.edges(data=True))
    node_count = graph.number_of_nodes()

    if is_supabase_enabled():
        if _load_meta(session_id) is None:
            return
        try:
            graph_json = nx.node_link_data(graph, edges="links")
        except TypeError:
            graph_json = nx.node_link_data(graph)
        upsert_rows(
            "session_graphs",
            {"session_id": session_id, "graph_json": graph_json},
            on_conflict="session_id",
        )
        patch_rows(
            "sessions",
            {"id": f"eq.{session_id}"},
            {"node_count": node_count, "edge_count": edge_count},
        )
        return

    if _load_meta(session_id) is None:
        return
    _session_dir(session_id).mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=_session_dir(session_id), delete=False) as temporary:
        path = Path(temporary.name)
        try:
            pickle.dump(graph, temporary)
        except Exception:
            path.unlink(missing_ok=True)
            raise
    try:
        path.replace(_graph_path(session_id))
    finally:
        path.unlink(missing_ok=True)
    meta = _load_meta(session_id)
    if meta:
        meta["node_count"] = node_count
        meta["edge_count"] = edge_count
        _save_meta(meta)
    logger.debug(
        "Session graph saved: %s | %d nodes, %d edges",
        session_id, graph.number_of_nodes(), graph.number_of_edges(),
    )


def get_session_graph_json(session_id: str) -> dict[str, Any]:
    """Return graph serialised to JSON-safe dict for the frontend."""
    from services.graph_store import serialize_graph
    return serialize_graph(get_session_graph(session_id))


# ── Chat history helpers ──────────────────────────────────────────────────────

@_state_locked
def get_session_chat(session_id: str) -> list[dict]:
    """Return the full chat history for a session (list of {role, content, timestamp})."""
    if is_supabase_enabled():
        rows = select_rows(
            "session_messages",
            filters={"session_id": f"eq.{session_id}"},
            order="id.asc",
        )
        return [
            {
                "role": row["role"],
                "content": row["content"],
                "timestamp": str(row["timestamp"]),
            }
            for row in rows
        ]

    p = _chat_path(session_id)
    if not p.exists():
        return []
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return []


@_state_locked
def append_session_chat(session_id: str, entry: dict, *entries: dict, expected_generation: int | None = None) -> bool:
    """Append a chat exchange atomically, retaining compatibility with single entries."""
    meta = _load_meta(session_id)
    if meta is None or (expected_generation is not None and meta.get("chat_generation", 0) != expected_generation):
        return False

    if is_supabase_enabled():
        now = _now_iso()
        rows = [
            {
                "session_id": session_id,
                "role": item["role"],
                "content": item["content"],
                "timestamp": item.get("timestamp") or now,
            }
            for item in (entry, *entries)
        ]
        upsert_rows("session_messages", rows)
        return True

    path = _chat_path(session_id)
    history = get_session_chat(session_id)
    history.extend({"timestamp": _now_iso(), **item} for item in (entry, *entries))
    _replace_json(path, history)
    return True


def get_saved_verification(session_id: str) -> dict | None:
    if is_supabase_enabled():
        rows = select_rows("session_verifications", filters={"session_id": f"eq.{session_id}"})
        return rows[0]["data"] if rows and isinstance(rows[0].get("data"), dict) else None

    try:
        return json.loads((_session_dir(session_id) / "verification.json").read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return None


@_state_locked
def save_verification(session_id: str, diagnosis: dict) -> None:
    if is_supabase_enabled():
        if _load_meta(session_id) is None:
            return
        upsert_rows(
            "session_verifications",
            {"session_id": session_id, "data": diagnosis},
            on_conflict="session_id",
        )
        return

    try:
        _replace_json(_session_dir(session_id) / "verification.json", diagnosis)
    except FileNotFoundError:
        pass


def _replace_json(path: Path, value: Any) -> None:
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as stream:
        temporary_path = Path(stream.name)
        try:
            json.dump(value, stream, indent=2, default=str)
            stream.close()
            temporary_path.replace(path)
        finally:
            temporary_path.unlink(missing_ok=True)


@_state_locked
def clear_session_chat(session_id: str) -> None:
    """Wipe history and invalidate replies that started before the reset."""
    meta = _load_meta(session_id)
    if meta is None:
        return
    meta["chat_generation"] = meta.get("chat_generation", 0) + 1
    _save_meta(meta)
    if is_supabase_enabled():
        delete_rows("session_messages", {"session_id": f"eq.{session_id}"})
        return
    _replace_json(_chat_path(session_id), [])


@_state_locked
def register_session_files(session_id: str, files: list[str]) -> dict | None:
    """Merge file registration under the same lock as metadata and graph counts."""
    meta = _load_meta(session_id)
    if meta is None:
        return None
    meta["files"] = list(dict.fromkeys([*meta.get("files", []), *files]))
    _save_meta(meta)
    return meta
