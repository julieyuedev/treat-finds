"""Resolve candidate Instagram handles against Business Discovery.

Candidates are seeded with best-guess handles taken from shop names, and a
plausible-looking handle is indistinguishable from a real one until something
asks Instagram. `drip-society` and `jujustable` sat in the source list for
weeks returning "Invalid user id" on every run before anyone noticed.

Read-only by design. It reports what resolves and how alive each account is;
enabling a source stays a decision made in Backstage. Run it from the
verify-sources workflow, which already holds IG_TOKEN.
"""
from __future__ import annotations

import os
import sys
from datetime import datetime, timezone

import requests

APP_URL = os.environ["APP_URL"].rstrip("/")
RUNNER_SECRET = os.environ["RUNNER_SECRET"]
IG_TOKEN = os.environ.get("IG_TOKEN", "")
IG_USER_ID = os.environ.get("IG_USER_ID", "")
GRAPH = "https://graph.facebook.com/v21.0"

_HDRS = {"authorization": f"Bearer {RUNNER_SECRET}"}

# An account that has not posted in this long is not worth a Haiku call every
# run, however real it is.
STALE_DAYS = 60


def candidates() -> list[dict]:
    """Every disabled, discovered source: the approval queue."""
    res = requests.get(f"{APP_URL}/api/sources", headers=_HDRS, timeout=30)
    res.raise_for_status()
    return res.json().get("candidates", [])


def probe(handle: str) -> dict:
    """One Business Discovery lookup. Returns a verdict rather than raising.

    Instagram answers a bad handle with a 400 "Invalid user id", which is the
    signal we actually want, so an error here is data and not a failure.
    """
    fields = (
        f"business_discovery.username({handle})"
        "{followers_count,media_count,media.limit(3){timestamp}}"
    )
    try:
        res = requests.get(
            f"{GRAPH}/{IG_USER_ID}",
            params={"fields": fields, "access_token": IG_TOKEN},
            timeout=20,
        )
        if res.status_code != 200:
            msg = res.json().get("error", {}).get("message", res.text[:80])
            return {"ok": False, "why": msg[:70]}
        bd = res.json().get("business_discovery", {})
        media = (bd.get("media") or {}).get("data") or []
        last = media[0].get("timestamp") if media else None
        age = None
        if last:
            when = datetime.fromisoformat(last.replace("+0000", "+00:00"))
            age = (datetime.now(timezone.utc) - when).days
        return {
            "ok": True,
            "followers": bd.get("followers_count"),
            "posts": bd.get("media_count"),
            "days_since_post": age,
        }
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "why": f"{type(e).__name__}: {e}"[:70]}


def main() -> int:
    if not (IG_TOKEN and IG_USER_ID):
        print("IG_TOKEN / IG_USER_ID not set - cannot verify", file=sys.stderr)
        return 1

    rows = candidates()
    if not rows:
        print("no unverified candidates in the queue")
        return 0

    print(f"probing {len(rows)} candidate handle(s)\n")
    live, dead, stale = [], [], []
    for c in rows:
        r = probe(c["ref"])
        if not r["ok"]:
            dead.append((c, r))
            print(f"  DEAD   @{c['ref']:<28} {r['why']}")
            continue
        age = r["days_since_post"]
        tag = "STALE " if age is not None and age > STALE_DAYS else "LIVE  "
        (stale if tag.strip() == "STALE" else live).append((c, r))
        print(
            f"  {tag} @{c['ref']:<28} {str(r['followers'] or '?'):>7} followers, "
            f"{r['posts'] or '?'} posts, last {age if age is not None else '?'}d ago"
        )

    print(f"\n{len(live)} live, {len(stale)} stale (>{STALE_DAYS}d), {len(dead)} unresolvable")
    if live:
        print("\nworth enabling in Backstage:")
        for c, r in sorted(live, key=lambda x: -(x[1]["followers"] or 0)):
            print(f"  {c['name']:<34} @{c['ref']:<26} {c.get('area') or ''}")
    if dead:
        print("\nhandles to correct or drop:")
        for c, _ in dead:
            print(f"  {c['name']:<34} @{c['ref']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
