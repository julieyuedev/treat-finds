#!/usr/bin/env python3
"""Treats Radar runner — one process per scheduled GH Actions tick (3x/week).

Pipeline:
  1. GET enabled sources from the app (app is source of truth).
  2. Per source: fetch raw content (website / IG Business Discovery) and let
     Haiku extract structured items.
  3. POST items to the app, which upserts Item history and tells us which are new.
  4. Google Places discovery pass -> POST nearby spots as disabled candidate
     sources for Julie to review (keeps cost + noise bounded).
  5. Sonnet ranks the aggregated tree into G/A/I candidates + consensus.
  6. POST the digest; the app enqueues a Discord notification (drained by a
     Vercel cron). DRY_RUN=1 prints the digest and writes nothing.

Env (GH Actions secrets): APP_URL, RUNNER_SECRET, ANTHROPIC_API_KEY, IG_TOKEN,
IG_USER_ID, GOOGLE_PLACES_KEY, PLACES_LAT, PLACES_LNG, PLACES_RADIUS_M,
GH_RUN_URL, DRY_RUN.
"""
from __future__ import annotations

import hashlib
import os
import sys
import time
import traceback
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone

import requests
from anthropic import Anthropic

import adapters
import analyst
import grounding
import seasonal
from julzops import post_run

APP_URL = os.environ["APP_URL"].rstrip("/")
RUNNER_SECRET = os.environ["RUNNER_SECRET"]
ANTHROPIC_API_KEY = os.environ["ANTHROPIC_API_KEY"]
IG_TOKEN = os.environ.get("IG_TOKEN", "")
IG_USER_ID = os.environ.get("IG_USER_ID", "")
GOOGLE_PLACES_KEY = os.environ.get("GOOGLE_PLACES_KEY", "")
# Theme fatigue reads Julie's OWN posts, which live on @treatswithjellie. That
# account sits in a different business portfolio than the system user the runner
# authenticates as, so it needs its own credential. Both optional: without them
# the ranker just gets an empty RECENTLY POSTED list.
IG_CONTENT_TOKEN = os.environ.get("IG_CONTENT_TOKEN", "")
IG_CONTENT_USER_ID = os.environ.get("IG_CONTENT_USER_ID", "")
PLACES_LAT = os.environ.get("PLACES_LAT", "")
PLACES_LNG = os.environ.get("PLACES_LNG", "")
PLACES_RADIUS_M = os.environ.get("PLACES_RADIUS_M", "16000")
GH_RUN_URL = os.environ.get("GH_RUN_URL") or None
DRY_RUN = os.environ.get("DRY_RUN", "0") == "1"
# Comma-separated slugs. When set, only these sources run. Ranking-prompt changes
# do not need all 43 sources re-extracted, and each source is a paid Haiku call,
# so a full run to test a prompt tweak wastes most of its spend. Testing the
# pillar/weirdness rules against ~6 sources costs roughly an eighth as much.
FORCE_EXTRACT = os.environ.get("FORCE_EXTRACT", "") == "1"
ONLY_SOURCES = [s.strip() for s in os.environ.get("ONLY_SOURCES", "").split(",") if s.strip()]

_HDRS = {"Authorization": f"Bearer {RUNNER_SECRET}"}


def _norm(name: str) -> str:
    return " ".join(name.lower().split())


def get_sources() -> list[dict]:
    res = requests.get(f"{APP_URL}/api/sources", headers=_HDRS, timeout=30)
    res.raise_for_status()
    return res.json().get("sources", [])


def get_produced() -> tuple[list[dict], list[str] | None]:
    """Recently filmed items, and the venues the app says are on cooldown.

    Returns (produced, benched). `produced` feeds theme fatigue; `benched` is
    the cooldown list. The app computes the cooldown rather than the runner
    re-deriving it: the window used to live in the API while the exemption rule
    lived here, so changing either one silently disagreed with the other.

    `benched` is None only when the app answered without one, which means an
    older deploy; the caller then derives it locally from `produced`.

    A failed request is a different case and must not be confused with it. With
    no data at all the local derivation yields an empty list, which silently
    means no cooldown and sends her back to a venue she filmed last week. The
    lookup raises instead, so the run stops rather than shipping a ticket built
    on a rule that did not apply.
    """
    try:
        res = requests.get(f"{APP_URL}/api/sources", headers=_HDRS, timeout=30)
        res.raise_for_status()
        body = res.json()
        rows = body.get("benched")
        benched = None if rows is None else [b["venue"] for b in rows if b.get("venue")]
        return body.get("produced", []), benched
    except Exception as e:  # noqa: BLE001
        print(f"  produced-items lookup FAILED, refusing to run without a cooldown — {e}", file=sys.stderr)
        raise


def ig_media_to_text(media: list[dict]) -> str:
    lines = []
    for m in media:
        cap = (m.get("caption") or "").replace("\n", " ").strip()
        lines.append(
            f"- POST ({m.get('timestamp', '')}, likes={m.get('like_count', 0)}): {cap}\n"
            f"    image_url: {m.get('media_url', '')}\n"
            f"    permalink: {m.get('permalink', '')}"
        )
    return "\n".join(lines)


def fetch_raw(source: dict) -> str:
    stype = source["type"]
    if stype == "website":
        if not source.get("ref"):
            return ""
        return adapters.fetch_website(source["ref"])
    if stype in ("ig_business", "grocery_aggregator"):
        if not (IG_TOKEN and IG_USER_ID and source.get("ref")):
            return ""
        media = adapters.fetch_ig_business(source["ref"], IG_USER_ID, IG_TOKEN)
        return ig_media_to_text(media)
    return ""


# Sources are pure network waits: an HTTP GET or an Instagram Graph call, each
# with a 20s ceiling. Read serially, 68 of them set the floor for the whole run
# at ~25 minutes. Ten at a time is enough to make the fetch phase disappear
# without hammering the IG Graph API hard enough to get rate limited.
FETCH_WORKERS = 10


# A ticket that is all grocery is a shelf, not a radar. The prompt asks for a
# spread and the ranker ignores it, so the cap is enforced here.
AISLE_CAP = 4

# How many candidates a ticket carries once a second pass has been merged in.
TICKET_LIMIT = 12


def drop_benched(candidates: list[dict], recent_venues: list[str]) -> tuple[list[dict], list[str]]:
    """Deterministic venue cooldown: drop candidates from venues just filmed.

    The prompt states the rule and the ranker still returned an 85C item on
    2026-08-11 while 85C was benched, so the prompt cannot be the enforcement
    layer - same reasoning as the grounding guard. Returns (kept, cut_labels).
    """
    if not recent_venues:
        return list(candidates), []
    benched = set(recent_venues)
    kept: list[dict] = []
    cut: list[str] = []
    for c in candidates:
        if benched.intersection(c.get("sources") or []):
            cut.append(f"{c.get('name')} ({', '.join(c.get('sources') or [])})")
        else:
            kept.append(c)
    return kept, cut


def apply_lane_cap(candidates: list[dict], cap: int = AISLE_CAP) -> tuple[list[dict], list[str]]:
    """Hold the aisle lane to `cap` items, highest-ranked first.

    Deliberately not backfilled from other lanes, because a thin ticket is
    honest information about the source mix. The house pick is exempt: it is
    never a grocery item by definition, but losing it to a lane cap would
    defeat the point of reserving it. Returns (kept, cut_names).
    """
    aisle_seen = 0
    kept: list[dict] = []
    cut: list[str] = []
    for c in candidates:
        if c.get("house_pick"):
            kept.append(c)
            continue
        if c.get("lane") == "aisle":
            aisle_seen += 1
            if aisle_seen > cap:
                cut.append(c.get("name", "?"))
                continue
        kept.append(c)
    return kept, cut


def merge_second_pass(existing: list[dict], new: list[dict], limit: int = TICKET_LIMIT) -> list[dict]:
    """Fold a second ranking pass into the ticket without reintroducing dupes.

    The ranker enforces one item per venue within a single answer, but the
    second pass is a separate answer, so appending it brought duplicates back:
    a ticket shipped with Beard Papa's twice this way. The house pick is pulled
    back in if the merge sorted it past the cutoff.
    """
    merged = analyst._one_per_venue(existing + new)
    # The second pass is its own ranking call and will happily crown its own
    # house pick, and _one_per_venue does not look at the flag. The 2026-08-23
    # digest shipped with two reserved slots this way.
    analyst._only_one_house_pick(merged)
    head = merged[:limit]
    if not any(c.get("house_pick") for c in head):
        keeper = next((c for c in merged if c.get("house_pick")), None)
        if keeper:
            head = head[: limit - 1] + [keeper]
    return head


def _fetch_one(source: dict) -> tuple[str, str, Exception | None]:
    """Fetch one source. Never raises: the caller decides what a failure means."""
    try:
        return source["slug"], fetch_raw(source), None
    except Exception as e:  # noqa: BLE001
        return source["slug"], "", e


def prefetch(sources: list[dict]) -> dict[str, str]:
    """Read every source concurrently, then hand the text to the serial loop.

    Only the fetch is parallel. Extraction, upserts and the aggregate list stay
    in source order on one thread, so nothing downstream has to be made
    thread-safe and the ranker sees the same ordering it always has.
    """
    started = time.time()
    raws: dict[str, str] = {}
    failures = 0
    with ThreadPoolExecutor(max_workers=FETCH_WORKERS) as pool:
        for slug, raw, err in pool.map(_fetch_one, sources):
            raws[slug] = raw
            if err is not None:
                failures += 1
                print(f"  {slug}: FETCH FAILED - {err}", file=sys.stderr)
    print(
        f"fetched {len(sources)} source(s) in {time.time() - started:.0f}s"
        f"{f', {failures} failed' if failures else ''}"
    )
    return raws


# Each extraction is one Haiku call producing ~2.6k output tokens, which
# measured 15-20s apiece. Serially, 60 of them were 23 of the 24 minutes a cold
# run took; the fetch phase, once parallel, was 6 seconds. Eight at a time
# keeps well inside the API's concurrency comfort while collapsing that.
EXTRACT_WORKERS = 8


def pre_extract(client: Anthropic, sources: list[dict], raws: dict[str, str]) -> dict[str, list[dict]]:
    """Run the Haiku reads concurrently, keyed by slug for the serial loop.

    Only the model call is parallel. Grounding, upserts and the aggregate list
    still happen one source at a time in the loop below, so ordering and every
    write stay exactly as they were.
    """
    if not sources:
        return {}
    started = time.time()
    out: dict[str, list[dict]] = {}

    def one(source: dict) -> tuple[str, list[dict], Exception | None]:
        try:
            return source["slug"], analyst.extract_items(client, source, raws.get(source["slug"], "")), None
        except Exception as e:  # noqa: BLE001
            return source["slug"], [], e

    failures = 0
    with ThreadPoolExecutor(max_workers=EXTRACT_WORKERS) as pool:
        for slug, items, err in pool.map(one, sources):
            out[slug] = items
            if err is not None:
                failures += 1
                print(f"  {slug}: EXTRACT FAILED - {err}", file=sys.stderr)
    print(
        f"extracted {len(sources)} source(s) in {time.time() - started:.0f}s"
        f"{f', {failures} failed' if failures else ''}"
    )
    return out


def upsert_items(source_id: str, items: list[dict], content_hash: str | None = None) -> list[dict]:
    """POST extracted items; app returns each with isNew + timesSeen. In dry-run,
    we skip the write and treat newness as unknown."""
    payload = {
        "sourceId": source_id,
        "items": [{**it, "normalizedName": _norm(it.get("name", ""))} for it in items if it.get("name")],
    }
    if DRY_RUN:
        return [{**it, "isNew": None, "timesSeen": None} for it in payload["items"]]
    if content_hash:
        payload["contentHash"] = content_hash
    res = requests.post(f"{APP_URL}/api/items/upsert", json=payload, headers=_HDRS, timeout=30)
    res.raise_for_status()
    return res.json().get("results", payload["items"])


# Where to look, and which lane of the order ticket each area feeds. Discovery
# used to run from one point near home with a 16km radius, which is why the pool
# was all Cedar Park bakeries: the Domain sat at the edge of it and downtown was
# outside entirely. Each area now gets its own search so the far lanes actually
# have somewhere to draw from.
DISCOVERY_AREAS = (
    ("nearby", PLACES_LAT, PLACES_LNG, PLACES_RADIUS_M),
    ("domain", "30.4009", "-97.7256", "3200"),
    ("downtown", "30.2672", "-97.7431", "4000"),
)


def content_hash(text: str) -> str:
    """Fingerprint of what a source is currently showing."""
    return hashlib.sha256(text.encode("utf-8", "ignore")).hexdigest()


def get_cached_items(days: int = 45) -> dict[str, list[dict]]:
    """Stored items per source id, for sources that have not changed.

    Reading captions is roughly three quarters of a run's cost, and most
    sources post nothing between a Sunday and a Wednesday. When a source's text
    is byte-identical to last run there is nothing new to read, so its items are
    rebuilt from history instead of being extracted again.
    """
    try:
        res = requests.get(
            f"{APP_URL}/api/items/cached?days={days}", headers=_HDRS, timeout=30
        )
        res.raise_for_status()
        return res.json().get("bySource", {})
    except Exception as e:  # noqa: BLE001
        print(f"  cached-items lookup failed, extracting everything — {e}", file=sys.stderr)
        return {}


def discover_and_register() -> int:
    if not GOOGLE_PLACES_KEY:
        return 0
    added = 0
    for lane, lat, lng, radius in DISCOVERY_AREAS:
        if not (lat and lng):
            continue
        try:
            places = adapters.discover_places(lat, lng, radius, GOOGLE_PLACES_KEY)
        except Exception as e:  # noqa: BLE001
            print(f"  places discovery FAILED for {lane} — {e}", file=sys.stderr)
            continue
        if DRY_RUN:
            print(f"  [dry-run] {lane}: discovered {len(places)} spots (not registered)")
            added += len(places)
            continue
        res = requests.post(
            f"{APP_URL}/api/sources/discover",
            json={"places": places, "lane": lane},
            headers=_HDRS,
            timeout=30,
        )
        res.raise_for_status()
        n = res.json().get("added", 0)
        print(f"  {lane}: {n} new candidate sources")
        added += n
    return added


def post_digest(payload: dict) -> None:
    res = requests.post(f"{APP_URL}/api/digests/ingest", json=payload, headers=_HDRS, timeout=30)
    if res.status_code >= 400:
        raise RuntimeError(f"digest ingest failed {res.status_code}: {res.text[:500]}")


def main() -> int:
    started = datetime.now(timezone.utc)
    status = "success"
    client = Anthropic(api_key=ANTHROPIC_API_KEY)
    keywords = seasonal.current_keywords()
    aggregated: list[dict] = []
    grounding_drops: dict[str, list[str]] = {}
    sources_run = 0

    try:
        meta = requests.get(f"{APP_URL}/api/sources", headers=_HDRS, timeout=30).json()
        # Admin pause stops only the cron runs; a manual dispatch always runs.
        if meta.get("schedulePaused") and os.environ.get("GITHUB_EVENT_NAME") == "schedule":
            print("schedule paused from the admin page — skipping this scheduled run")
            return 0
        sources = [s for s in meta.get("sources", []) if s.get("type") != "place"]
        if ONLY_SOURCES:
            sources = [s for s in sources if s.get("slug") in ONLY_SOURCES]
            print(f"ONLY_SOURCES set — restricted to {len(sources)}: {[s['slug'] for s in sources]}")
        print(f"running {len(sources)} source(s); seasonal: {keywords}")

        cached = get_cached_items()
        reused_sources = 0
        raws = prefetch(sources)

        # Work out which sources actually need a Haiku read before doing any of
        # them, so they can go through the pool together. Same condition the
        # loop applies below; it just has to be known in advance now.
        def needs_read(src: dict) -> bool:
            raw = raws.get(src["slug"], "")
            if not raw.strip():
                return False
            if FORCE_EXTRACT:
                return True
            stored = cached.get(src["id"]) or []
            return not (stored and content_hash(raw) == (src.get("contentHash") or ""))

        extracted = pre_extract(client, [s for s in sources if needs_read(s)], raws)

        for src in sources:
            try:
                raw = raws.get(src["slug"], "")
                if not raw.strip():
                    print(f"  {src['slug']}: no content")
                    continue
                digest_hash = content_hash(raw)
                stored = cached.get(src["id"]) or []
                # Nothing new posted and we already know what is there: reuse
                # history rather than paying to read the same captions again.
                if stored and digest_hash == (src.get("contentHash") or "") and not FORCE_EXTRACT:
                    for it in stored:
                        aggregated.append(
                            {
                                "name": it.get("name"),
                                "source": src["name"],
                                "kind": src.get("kind"),
                                "area": src.get("area") or "",
                                "lane": src.get("lane"),
                                "slot": src.get("slot"),
                                "category": it.get("category"),
                                "is_new": False,
                                "times_seen": it.get("times_seen"),
                                "emphasis": it.get("emphasis", 0),
                                # Traction is stored per item, so a reused source
                                # keeps the like count it was first seen with
                                # rather than reporting zero and being demoted.
                                "source_likes": it.get("source_likes", 0),
                                "is_seasonal": it.get("is_seasonal", False),
                                "seasonal_tag": it.get("seasonal_tag", ""),
                                "image_url": it.get("image_url", ""),
                                "permalink": it.get("permalink", ""),
                            }
                        )
                    sources_run += 1
                    reused_sources += 1
                    print(f"  {src['slug']}: unchanged, reused {len(stored)} stored item(s)")
                    continue
                items = extracted.get(src["slug"], [])
                if not items:
                    # Half the pool has never yielded an item. Print what the
                    # extractor was actually given so a silent zero can be told
                    # apart from an empty fetch.
                    print(f"  {src['slug']}: 0 items from {len(raw)} chars of text")
                # Grounding guard: drop items the source text doesn't support.
                items, dropped = grounding.filter_grounded(items, raw)
                if dropped:
                    grounding_drops[src["slug"]] = dropped
                    print(f"  {src['slug']}: dropped {len(dropped)} ungrounded -> {dropped}")
                results = upsert_items(src["id"], items, digest_hash)
                by_norm = {r.get("normalizedName") or _norm(r.get("name", "")): r for r in results}
                for it in items:
                    r = by_norm.get(_norm(it.get("name", "")), {})
                    # Julie ticked "don't regenerate" on this one. It was found
                    # again, and it stays out of the ranker's sight.
                    if r.get("dismissed"):
                        continue
                    aggregated.append(
                        {
                            "name": it.get("name"),
                            "source": src["name"],
                            "kind": src.get("kind"),
                            # Where in the metro this source sits, so the
                            # ranker can spread a ticket instead of sending
                            # her to the same part of town five times.
                            "area": src.get("area") or "",
                            # Which ticket lane this find sits in. Null for
                            # citywide feeds, where the ranker has to read the
                            # venue out of the item itself.
                            "lane": src.get("lane"),
                            "slot": src.get("slot"),
                            "category": it.get("category"),
                            "is_new": r.get("isNew"),
                            "times_seen": r.get("timesSeen"),
                            "emphasis": it.get("emphasis", 0),
                            # Real engagement on the post this came from, so the
                            # ranker has evidence rather than only its instinct.
                            "source_likes": it.get("source_likes", 0),
                            "is_seasonal": it.get("is_seasonal", False),
                            "seasonal_tag": it.get("seasonal_tag", ""),
                            "image_url": it.get("image_url", ""),
                            "permalink": it.get("permalink", ""),
                        }
                    )
                sources_run += 1
                print(f"  {src['slug']}: {len(items)} item(s)")
            except Exception as e:  # noqa: BLE001
                print(f"  {src['slug']}: FAILED — {e}", file=sys.stderr)

        if reused_sources:
            print(f"  reused {reused_sources} unchanged source(s), skipping their extraction")
        added = discover_and_register()
        if added:
            print(f"  discovery: {added} new candidate spot(s)")

        if not aggregated:
            print("no items gathered — skipping digest")
            return 0

        recent_posts = []
        if IG_CONTENT_TOKEN and IG_CONTENT_USER_ID:
            recent_posts = adapters.fetch_own_recent_posts(IG_CONTENT_USER_ID, IG_CONTENT_TOKEN)
            print(f"  theme fatigue: {len(recent_posts)} post(s) from the last 30 days")
        else:
            print("  theme fatigue: no content token set — skipping", file=sys.stderr)

        # Venues she filmed at recently, benched so the ticket sends her somewhere
        # new. Sources flagged cooldownExempt stay eligible: grocery and big-box
        # because stock rotates, plus large chains like 85C that carry a wide menu
        # and are close enough to revisit. The app decides; see get_produced.
        produced, benched = get_produced()
        if benched is None:
            recent_venues = sorted(
                {p["venue"] for p in produced if not p.get("cooldownExempt") and p.get("venue")}
            )
        else:
            recent_venues = sorted(set(benched))
        if produced:
            print(f"  produced: {len(produced)} item(s) filmed recently; {len(recent_venues)} venue(s) on cooldown")
            recent_posts = [f"MADE: {p['name']} ({p['venue']})" for p in produced] + recent_posts

        rated = []
        try:
            rated = requests.get(f"{APP_URL}/api/sources", headers=_HDRS, timeout=30).json().get("rated", [])
            if rated:
                print(f"  lameness ratings: {len(rated)} item(s) rated by Julie")
        except Exception as e:  # noqa: BLE001
            print(f"  ratings lookup failed — {e}", file=sys.stderr)

        digest = analyst.build_digest(
            client,
            aggregated,
            keywords,
            recent_venues=recent_venues,
            recent_posts=recent_posts,
            rated=rated,
        )

        # Deterministic venue cooldown. The prompt states the rule and the ranker
        # still returned an 85°C item on 2026-08-11 while 85°C was benched, so
        # the prompt cannot be the enforcement layer — same reasoning as the
        # grounding guard. Drop the candidates here instead of asking nicely.
        def bench(cands: list[dict]) -> list[dict]:
            kept, cut = drop_benched(cands, recent_venues)
            if cut:
                print(f"  cooldown guard: dropped {len(cut)} candidate(s) -> {cut}")
            return kept

        digest["candidates"] = bench(digest.get("candidates", []))

        # Julie's rule: if the first pass comes back thin, keep searching rather
        # than settle. One extra ranking call (~$0.10-0.15) over the same item
        # pool, explicitly excluding what was already proposed; the weirdness
        # floor still applies, so an empty second pass is a valid answer.
        if len(digest["candidates"]) < 6:
            proposed = [c.get("name", "") for c in digest["candidates"]]
            print(f"  thin digest ({len(proposed)}) — second pass for overlooked finds")
            try:
                extra = analyst.build_digest(
                    client,
                    aggregated,
                    keywords,
                    recent_venues=recent_venues,
                    recent_posts=recent_posts,
                    rated=rated,
                    exclude=proposed or ["(nothing survived the first pass)"],
                    allow_empty=True,
                )
                seen = {p.lower() for p in proposed}
                new = bench(
                    [c for c in extra.get("candidates", []) if c.get("name", "").lower() not in seen]
                )
                if new:
                    # Dedupe the MERGED list. The ranker enforces one item per
                    # venue within a single answer, but the second pass is a
                    # separate answer, so appending it reintroduced duplicates:
                    # a ticket shipped with Beard Papa's twice this way.
                    digest["candidates"] = merge_second_pass(digest["candidates"], new)
                    print(f"  second pass added {len(new)} candidate(s)")
                else:
                    print("  second pass found nothing that clears the bar")
            except Exception as e:  # noqa: BLE001
                print(f"  second pass failed — {e}", file=sys.stderr)

        capped, cut_for_lane = apply_lane_cap(digest["candidates"])
        if cut_for_lane:
            print(f"  lane cap: dropped {len(cut_for_lane)} aisle item(s) -> {cut_for_lane}")
        digest["candidates"] = capped

        if not digest["candidates"]:
            print("  no candidates cleared the bar this run", file=sys.stderr)
        stats = {
            "newCount": sum(1 for a in aggregated if a.get("is_new")),
            "seasonalCount": sum(1 for a in aggregated if a.get("is_seasonal")),
            "consensusCount": len(digest.get("consensus", [])),
            "sourcesRun": sources_run,
            "droppedCount": sum(len(v) for v in grounding_drops.values()),
            "costUsd": analyst.run_cost()["usd"],
        }
        payload = {
            "runDate": date.today().isoformat(),
            "summary": digest.get("summary", ""),
            "candidates": digest.get("candidates", []),
            "consensus": digest.get("consensus", []),
            "stats": stats,
            "runUrl": GH_RUN_URL,
            "rawJson": {
                "digest": digest,
                "itemCount": len(aggregated),
                "groundingDrops": grounding_drops,
            },
        }

        if DRY_RUN:
            import json
            print("\n=== DRY RUN DIGEST ===")
            print(json.dumps(payload, ensure_ascii=False, indent=2))
        else:
            post_digest(payload)
            print(f"\ndigest posted: {len(payload['candidates'])} candidates, stats={stats}")
            u = analyst.run_cost()
            print(
                f"run cost: ${u['usd']:.2f} "
                f"(haiku {u['haiku_in']/1000:.0f}k in/{u['haiku_out']/1000:.1f}k out, "
                f"judge {u['judge_in']/1000:.0f}k in/{u['judge_out']/1000:.1f}k out, "
                f"{u['calls']} calls)"
            )

        return 0
    except Exception as e:  # noqa: BLE001
        status = "failure"
        print(f"runner FAILED — {e}", file=sys.stderr)
        traceback.print_exc()
        return 1
    finally:
        post_run(
            started_at=started,
            ended_at=datetime.now(timezone.utc),
            status=status,
            run_url=GH_RUN_URL,
            metadata={"sourcesRun": sources_run, "items": len(aggregated)},
        )


if __name__ == "__main__":
    sys.exit(main())
