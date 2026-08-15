"""POST run telemetry to JulzOps. Never raises — failure is logged and the
runner continues. Ships only run-metadata; cost is reconciled centrally in
JulzOps via the Anthropic Cost API. projectSlug must exist in JulzOps's Project
table or the endpoint 404s and we skip silently (Julie seeds it once).
"""
from __future__ import annotations

import os
import sys
from datetime import datetime

import requests

JULZOPS_INGEST_URL = os.environ.get("JULZOPS_INGEST_URL", "")
JULZOPS_INGEST_SECRET = os.environ.get("JULZOPS_INGEST_SECRET", "")


def post_run(
    started_at: datetime,
    ended_at: datetime,
    status: str,
    run_url: str | None,
    metadata: dict | None = None,
) -> None:
    if not JULZOPS_INGEST_URL or not JULZOPS_INGEST_SECRET:
        return
    payload = {
        "projectSlug": "treats-radar",
        "source": "github_actions",
        "workflowTitle": f"Treats Radar — {started_at.strftime('%Y-%m-%d')}",
        "startedAt": started_at.isoformat(),
        "endedAt": ended_at.isoformat(),
        "durationMs": int((ended_at - started_at).total_seconds() * 1000),
        "status": status,
        "runUrl": run_url,
        "metadata": metadata or {},
    }
    try:
        res = requests.post(
            f"{JULZOPS_INGEST_URL.rstrip('/')}/api/ingest/cost",
            json=payload,
            headers={"Authorization": f"Bearer {JULZOPS_INGEST_SECRET}"},
            timeout=10,
        )
        if res.status_code >= 400:
            print(f"julzops: POST failed {res.status_code} {res.text[:200]}", file=sys.stderr)
    except Exception as e:  # noqa: BLE001
        print(f"julzops: POST errored: {e}", file=sys.stderr)
