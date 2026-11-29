"""Persistent runtime settings store for playbook thresholds (Supabase + local disk fallback)."""
from __future__ import annotations

import json
import os
from pathlib import Path

from services.storage_lock import storage_lock
from services.supabase_client import is_supabase_enabled, select_rows, upsert_rows

_DATA_ROOT = Path(
    os.getenv("LOGMIND_DATA_DIR")
    or ("/tmp/logmind-data" if os.getenv("VERCEL") else str(Path(__file__).resolve().parent.parent / "data"))
)
_SETTINGS_PATH = _DATA_ROOT / "settings.json"
_SETTINGS_LOCK = _DATA_ROOT / ".settings.lock"

DEFAULT_THRESHOLDS: dict[str, float] = {
    "cpu_percent": 80.0,
    "memory_percent": 85.0,
    "queue_depth": 100.0,
    "error_rate": 0.05,
}


def _sanitize_thresholds(saved: dict | None) -> dict[str, float]:
    data = dict(DEFAULT_THRESHOLDS)
    if isinstance(saved, dict):
        for key in DEFAULT_THRESHOLDS:
            val = saved.get(key)
            if isinstance(val, (int, float)) and not isinstance(val, bool) and val > 0:
                data[key] = float(val)
    return data


def get_thresholds() -> dict[str, float]:
    if is_supabase_enabled():
        try:
            rows = select_rows("workspace_settings", filters={"key": "eq.thresholds"})
            if rows:
                return _sanitize_thresholds(rows[0].get("value"))
        except Exception:
            pass
        return dict(DEFAULT_THRESHOLDS)

    with storage_lock(_SETTINGS_LOCK):
        saved = None
        if _SETTINGS_PATH.exists():
            try:
                saved = json.loads(_SETTINGS_PATH.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                saved = None
        return _sanitize_thresholds(saved)


def update_thresholds(updates: dict[str, float]) -> dict[str, float]:
    current = get_thresholds()
    for key in DEFAULT_THRESHOLDS:
        if key in updates and updates[key] is not None:
            val = float(updates[key])
            if val <= 0:
                raise ValueError(f"{key} must be positive.")
            if key in ("cpu_percent", "memory_percent") and val > 100:
                raise ValueError(f"{key} cannot exceed 100.")
            if key == "error_rate" and val > 1:
                raise ValueError("error_rate must be between 0 and 1.")
            current[key] = val

    if is_supabase_enabled():
        upsert_rows(
            "workspace_settings",
            {"key": "thresholds", "value": current},
            on_conflict="key",
        )
        return current

    with storage_lock(_SETTINGS_LOCK):
        _SETTINGS_PATH.parent.mkdir(parents=True, exist_ok=True)
        _SETTINGS_PATH.write_text(json.dumps(current, indent=2), encoding="utf-8")
    return current
