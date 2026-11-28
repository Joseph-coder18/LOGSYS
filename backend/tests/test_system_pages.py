"""Tests for /api/dashboard, /api/benchmarks, and /api/settings endpoints."""
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi.testclient import TestClient

from main import app
from services import settings_store


def test_dashboard_and_settings_endpoints():
    client = TestClient(app)
    with TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        with (
            patch.object(settings_store, "_SETTINGS_PATH", tmp_path / "settings.json"),
            patch.object(settings_store, "_SETTINGS_LOCK", tmp_path / ".settings.lock"),
        ):
            dash = client.get("/api/dashboard")
            assert dash.status_code == 200
            body = dash.json()
            assert "total_incidents" in body
            assert "incidents" in body

            cfg = client.get("/api/settings")
            assert cfg.status_code == 200
            assert cfg.json()["thresholds"]["cpu_percent"] == 80.0

            upd = client.patch("/api/settings/thresholds", json={"cpu_percent": 90.0})
            assert upd.status_code == 200
            assert upd.json()["thresholds"]["cpu_percent"] == 90.0

            bad = client.patch("/api/settings/thresholds", json={"cpu_percent": 150.0})
            assert bad.status_code == 422


def test_benchmarks_endpoint():
    client = TestClient(app)
    res = client.get("/api/benchmarks")
    assert res.status_code in (200, 404)
    if res.status_code == 200:
        body = res.json()
        assert "retrieval" in body
        assert "verifier" in body

