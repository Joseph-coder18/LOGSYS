"""Persistent runtime settings store for playbook thresholds."""
from __future__ import annotations

import json
from pathlib import Path

from services.storage_lock import storage_lock

_SETTINGS_PATH = Path(__file__).resolve().parent.parent / "data" / "settings.json"
_SETTINGS_LOCK = Path(__file__).resolve().parent.parent / "data" / ".settings.lock"

DEFAULT_THRESHOLDS: dict[str, float] = {
    "cpu_percent": 80.0,
    "memory_percent": 85.0,
    "queue_depth": 100.0,
    "error_rate": 0.05,
}


def get_thresholds() -> dict[str, float]:
    with storage_lock(_SETTINGS_LOCK):
        data = dict(DEFAULT_THRESHOLDS)
        if _SETTINGS_PATH.exists():
            try:
                saved = json.loads(_SETTINGS_PATH.read_text(encoding="utf-8"))
                if isinstance(saved, dict):
                    for key in DEFAULT_THRESHOLDS:
                        val = saved.get(key)
                        if isinstance(val, (int, float)) and not isinstance(val, bool) and val > 0:
                            data[key] = float(val)
            except (OSError, ValueError):
                pass
        return data


def update_thresholds(updates: dict[str, float]) -> dict[str, float]:
    with storage_lock(_SETTINGS_LOCK):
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
        _SETTINGS_PATH.parent.mkdir(parents=True, exist_ok=True)
        _SETTINGS_PATH.write_text(json.dumps(current, indent=2), encoding="utf-8")
        return current

