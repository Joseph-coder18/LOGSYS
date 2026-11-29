"""Lightweight Supabase PostgREST client over httpx (zero binary dependencies)."""
from __future__ import annotations

import logging
import os
from typing import Any

import httpx

logger = logging.getLogger("logmind.supabase")

_TIMEOUT = 15.0


def is_supabase_enabled() -> bool:
    return bool(os.getenv("SUPABASE_URL", "").strip() and os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip())


def _base_url() -> str:
    return os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1"


def _headers(prefer: str | None = None) -> dict[str, str]:
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"].strip()
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer
    return headers


def select_rows(
    table: str,
    *,
    filters: dict[str, str] | None = None,
    order: str | None = None,
    select: str = "*",
) -> list[dict[str, Any]]:
    params: dict[str, str] = {"select": select}
    if filters:
        params.update(filters)
    if order:
        params["order"] = order
    resp = httpx.get(f"{_base_url()}/{table}", headers=_headers(), params=params, timeout=_TIMEOUT)
    resp.raise_for_status()
    return resp.json()


def upsert_rows(table: str, rows: list[dict[str, Any]] | dict[str, Any], on_conflict: str | None = None) -> list[dict[str, Any]]:
    payload = rows if isinstance(rows, list) else [rows]
    if not payload:
        return []
    params: dict[str, str] = {}
    if on_conflict:
        params["on_conflict"] = on_conflict
    resp = httpx.post(
        f"{_base_url()}/{table}",
        headers=_headers("resolution=merge-duplicates,return=representation"),
        params=params,
        json=payload,
        timeout=_TIMEOUT,
    )
    resp.raise_for_status()
    return resp.json()


def patch_rows(table: str, filters: dict[str, str], values: dict[str, Any]) -> list[dict[str, Any]]:
    resp = httpx.patch(
        f"{_base_url()}/{table}",
        headers=_headers("return=representation"),
        params=filters,
        json=values,
        timeout=_TIMEOUT,
    )
    resp.raise_for_status()
    return resp.json()


def delete_rows(table: str, filters: dict[str, str]) -> list[dict[str, Any]]:
    resp = httpx.delete(
        f"{_base_url()}/{table}",
        headers=_headers("return=representation"),
        params=filters,
        timeout=_TIMEOUT,
    )
    resp.raise_for_status()
    return resp.json()

