"""Source adapters — each returns raw, un-interpreted content for the analyst.

Adapters never decide what's "new" or "trending" (the app does that from Item
history) and never structure items (Haiku does that in analyst.extract_items).
Their only job is to fetch and hand back clean-ish text or media records.

  fetch_website(url)               -> str   (page text, truncated)
  fetch_ig_business(handle, ...)   -> list[dict]  recent media records
  discover_places(lat, lng, ...)   -> list[dict]  nearby bakery/cafe candidates
"""
from __future__ import annotations

import httpx
import requests
from bs4 import BeautifulSoup

GRAPH_BASE = "https://graph.facebook.com/v21.0"
PLACES_NEARBY = "https://maps.googleapis.com/maps/api/place/nearbysearch/json"

_UA = "Mozilla/5.0 (compatible; TreatsRadar/0.1; +https://treats-radar.treatswithjellie.com)"
_MAX_TEXT = 12000


def fetch_website(url: str, timeout: float = 20.0) -> str:
    """Fetch a page and return readable text, tags/scripts stripped."""
    resp = httpx.get(
        url,
        headers={"User-Agent": _UA, "Accept-Language": "en-US,en;q=0.9"},
        timeout=timeout,
        follow_redirects=True,
    )
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg", "header", "footer", "nav"]):
        tag.decompose()
    # Keep alt text — product images often carry the item name there.
    for img in soup.find_all("img"):
        alt = (img.get("alt") or "").strip()
        if alt:
            img.replace_with(f" [img: {alt}] ")
    text = " ".join(soup.get_text(separator=" ").split())
    return text[:_MAX_TEXT]


def fetch_ig_business(
    handle: str, ig_user_id: str, token: str, limit: int = 12, timeout: float = 20.0
) -> list[dict]:
    """Instagram Business Discovery — public business/creator accounts only.

    Returns recent media as [{caption, like_count, comments_count, timestamp,
    media_url, permalink}]. Raises on API error (caller catches per-source).
    """
    media_fields = (
        f"media.limit({limit}){{caption,like_count,comments_count,timestamp,"
        f"media_url,permalink,media_type}}"
    )
    fields = f"business_discovery.username({handle}){{followers_count,media_count,{media_fields}}}"
    resp = requests.get(
        f"{GRAPH_BASE}/{ig_user_id}",
        params={"fields": fields, "access_token": token},
        timeout=timeout,
    )
    if resp.status_code >= 400:
        raise RuntimeError(f"IG business_discovery({handle}) {resp.status_code}: {resp.text[:300]}")
    bd = resp.json().get("business_discovery", {})
    return bd.get("media", {}).get("data", [])


def fetch_own_recent_posts(
    ig_user_id: str, token: str, days: int = 30, limit: int = 25, timeout: float = 20.0
) -> list[str]:
    """Julie's own recent captions — the ground truth for what she's already covered.

    Used for the theme-fatigue rule: the ranker should stop resurfacing a theme
    she just posted (Dubai chocolate three times running, say). Unlike the venue
    cooldown, this reads what she ACTUALLY published rather than what a digest
    proposed, so it needs no separate tracking table.

    NOTE: this needs a token that can reach her content account, which is a
    different account from the one the runner authenticates as for
    business_discovery. Returns [] on any failure so a missing or expired
    content token degrades to "no fatigue data" instead of killing the run.
    """
    from datetime import datetime, timedelta, timezone

    fields = f"media.limit({limit}){{caption,timestamp}}"
    try:
        resp = requests.get(
            f"{GRAPH_BASE}/{ig_user_id}",
            params={"fields": fields, "access_token": token},
            timeout=timeout,
        )
        if resp.status_code >= 400:
            return []
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        out = []
        for m in resp.json().get("media", {}).get("data", []):
            ts = m.get("timestamp", "")
            try:
                when = datetime.fromisoformat(ts.replace("Z", "+00:00"))
            except ValueError:
                continue
            if when < cutoff:
                continue
            cap = " ".join((m.get("caption") or "").split())
            if cap:
                out.append(cap[:180])
        return out
    except Exception:  # noqa: BLE001
        return []


# What counts as a find. The first pass was bakeries and cafes only, which is
# why nothing Japanese, Korean, or street-food shaped ever entered the pool.
DISCOVERY_PASSES = (
    ("bakery", "bakery dessert pastry treats"),
    ("cafe", "cafe dessert boba matcha"),
    ("restaurant", "japanese korean onigiri taiyaki sando sushi"),
    ("restaurant", "food truck street food night market"),
)


def discover_places(
    lat: str,
    lng: str,
    radius_m: str,
    key: str,
    timeout: float = 20.0,
    passes: tuple[tuple[str, str], ...] = DISCOVERY_PASSES,
) -> list[dict]:
    """Google Places Nearby Search around a point.

    Returns [{name, place_id, rating, user_ratings_total, vicinity, website?}].
    Discovery only — these become candidate Source rows (disabled until Julie
    reviews), not items.
    """
    out: dict[str, dict] = {}
    for place_type, keyword in passes:
        resp = requests.get(
            PLACES_NEARBY,
            params={
                "location": f"{lat},{lng}",
                "radius": radius_m,
                "type": place_type,
                "keyword": keyword,
                "key": key,
            },
            timeout=timeout,
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"Places nearby {resp.status_code}: {resp.text[:300]}")
        data = resp.json()
        if data.get("status") not in ("OK", "ZERO_RESULTS"):
            raise RuntimeError(f"Places status {data.get('status')}: {data.get('error_message', '')}")
        for r in data.get("results", []):
            pid = r.get("place_id")
            if not pid:
                continue
            out[pid] = {
                "name": r.get("name"),
                "place_id": pid,
                "rating": r.get("rating"),
                "user_ratings_total": r.get("user_ratings_total"),
                "vicinity": r.get("vicinity"),
            }
    return list(out.values())
