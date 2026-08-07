"""Claude pipeline: Haiku extracts structured items per source; Sonnet ranks the
aggregated tree into hook-ready candidates mapped to Julie's G/A/I slots.

Model routing mirrors swirl-series: cheap structuring on Haiku, judgment on
Sonnet. (Opus is overkill here — the judgment is bounded ranking + hook
writing, not open-ended reasoning. Bump build_digest to Opus only if quality
demands it; it ~3x's the per-run cost.)
"""
from __future__ import annotations

import json

from anthropic import Anthropic

HAIKU = "claude-haiku-4-5-20251001"
SONNET = "claude-sonnet-4-6"

# Slots (recalibrated 2026-06-30, cuisine-agnostic): map content angle, not cuisine.
SLOT_GUIDE = (
    "growth = a viral / high-reach SINGLE-ITEM find (one buzzy treat, dissected — "
    "e.g. the Angel Hair bar, a viral grocery find); "
    "income = a local independent hidden-gem spot with ONE signature item (a small "
    "cafe, indie bakery, pop-up, or market vendor); "
    "authority = an opinion / verdict POV on ONE item (save-bait; not a multi-item ranking)."
)

_EXTRACT_TOOL = {
    "name": "submit_items",
    "description": "Return the distinct treat/bakery/grocery products found in this source's content.",
    "input_schema": {
        "type": "object",
        "properties": {
            "items": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "name": {"type": "string", "description": "Product name as the source names it."},
                        "category": {"type": "string", "description": "e.g. pastry, cake, cookie, drink, mochi, cream puff, seasonal-special."},
                        "description": {"type": "string"},
                        "image_url": {"type": "string"},
                        "permalink": {"type": "string"},
                        "emphasis": {"type": "integer", "description": "0-3: how prominently featured/repeated (3 = hero/banner/pinned)."},
                        "is_seasonal": {"type": "boolean"},
                        "seasonal_tag": {"type": "string", "description": "e.g. sakura, pumpkin, peppermint — empty if not seasonal."},
                    },
                    "required": ["name"],
                },
            }
        },
        "required": ["items"],
    },
}

_DIGEST_TOOL = {
    "name": "submit_digest",
    "description": "Return ranked, hook-ready content candidates plus cross-source consensus clusters.",
    "input_schema": {
        "type": "object",
        "properties": {
            "summary": {"type": "string", "description": "1-2 SHORT sentences max: the headline of what's worth filming this cycle. Terse — Julie skims this."},
            "candidates": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "name": {"type": "string"},
                        "slot": {"type": "string", "enum": ["growth", "authority", "income"]},
                        "hook": {"type": "string", "description": "Scroll-stopping first on-screen line. Sentence case."},
                        "storyline": {"type": "string", "description": "ONE line, max ~12 words: reel format + angle only, e.g. 'ranking reel — slice all three, crown a winner'. NO production detail."},
                        "sources": {"type": "array", "items": {"type": "string"}},
                        "is_new": {"type": "boolean"},
                        "is_seasonal": {"type": "boolean"},
                        "consensus_count": {"type": "integer", "description": "How many sources feature this item/flavor."},
                        "emphasis": {"type": "integer"},
                        "image_url": {"type": "string"},
                        "permalink": {"type": "string"},
                        "why": {"type": "string", "description": "Short rationale for the ranking."},
                    },
                    "required": ["name", "slot", "hook", "storyline", "sources"],
                },
            },
            "consensus": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "theme": {"type": "string", "description": "Shared flavor/item across sources, e.g. 'matcha cream puff'."},
                        "items": {"type": "array", "items": {"type": "string"}},
                        "sources": {"type": "array", "items": {"type": "string"}},
                        "count": {"type": "integer"},
                    },
                    "required": ["theme", "sources", "count"],
                },
            },
        },
        "required": ["summary", "candidates", "consensus"],
    },
}


def _tool_input(resp, tool_name: str) -> dict | None:
    for block in resp.content:
        if getattr(block, "type", None) == "tool_use" and block.name == tool_name:
            return block.input
    return None


def extract_items(client: Anthropic, source: dict, raw_text: str) -> list[dict]:
    """Haiku: turn one source's raw content into structured items."""
    if not raw_text.strip():
        return []
    system = [
        {
            "type": "text",
            "text": (
                "You extract concrete, named, standout food and drink items from a source's "
                "content — anything cute, distinctive, viral, new, or seasonal that a small cute "
                "cafe, bakery, dessert spot, coffee shop, pop-up, or independent restaurant is "
                "showcasing. Be cuisine- and category-agnostic: pastries, cakes, cookies, mochi, "
                "cream puffs, fruit sandos, salt bread, specialty/Vietnamese coffee, matcha and "
                "creative drinks, plated desserts, and one-off pop-up specials all count — including "
                "a standout item at a place that isn't primarily a dessert shop (e.g. a viral "
                "strawberry sando at a sushi spot). Only real items a customer could buy or a post "
                "is showcasing — skip navigation, marketing slogans, store hours, and generic "
                "category words. Prefer specific names ('Honey Lavender Fatcaron') over generic "
                "('macaron'). Set emphasis high for hero/banner/pinned/repeated items. Mark "
                "is_seasonal only when the name or context signals a limited/seasonal release. "
                "Preserve any image_url and permalink you see verbatim. If nothing qualifies, "
                "return an empty list."
            ),
            "cache_control": {"type": "ephemeral"},
        }
    ]
    user = (
        f"SOURCE: {source.get('name')} (type={source.get('type')}, kind={source.get('kind')})\n\n"
        f"CONTENT:\n{raw_text}"
    )
    resp = client.messages.create(
        model=HAIKU,
        max_tokens=2000,
        system=system,
        tools=[_EXTRACT_TOOL],
        tool_choice={"type": "tool", "name": "submit_items"},
        messages=[{"role": "user", "content": user}],
    )
    args = _tool_input(resp, "submit_items")
    return (args or {}).get("items", [])


def build_digest(
    client: Anthropic,
    aggregated: list[dict],
    seasonal_keywords: list[str],
    model: str = SONNET,
) -> dict:
    """Sonnet: rank the cross-source item tree into G/A/I candidates + consensus.

    `aggregated` items carry: name, source, kind, slot, category, is_new,
    times_seen, emphasis, is_seasonal, seasonal_tag, image_url, permalink.
    """
    system = [
        {
            "type": "text",
            "text": (
                "You are the content scout for a Cedar Park / Lakeline (ATX) lifestyle + treats "
                "creator who features small, independent, genuinely cute spots — cute cafes and "
                "coffee (incl. Vietnamese drip and matcha), indie bakeries and dessert shops, viral "
                "items at any small spot, pop-ups and market vendors, and tiny independent "
                "restaurants with one standout cute or viral thing. From items observed across "
                "sources, pick and rank the best reel candidates for this cycle.\n\n"
                "The unifying filter for a great candidate: small / independent / genuinely cute / "
                "good — with a HOOK. A hook is one of: it's viral/buzzy; it's new (a new opening or a "
                "new/seasonal drop); or it's an 'I've always wanted to try that' curiosity (e.g. "
                "Vietnamese coffee, salt bread). The item or experience is the unit, not the venue's "
                "cuisine.\n\n"
                f"SLOTS: {SLOT_GUIDE}\n\n"
                "BUDGET RULE (recalibrated 2026-08-07, non-negotiable): Julie buys ONE item "
                "per feature. Every storyline must work with a single purchase. NO 'try all "
                "five', NO multi-item rankings, NO hauls. A showdown is allowed ONLY as a "
                "2-item head-to-head and ONLY when it is genuinely worth settling; treat it "
                "as the rare exception, never the default.\n\n"
                "TWO PRIORITY FORMATS - hunt for these explicitly and name them in the "
                "storyline when they fit:\n"
                "(A) SINGLE-ITEM FEATURE: one interesting/viral treat, dissected on camera - "
                "cut it open, the reveal, honest verdict; any history/lore goes in the caption "
                "(her Angel Hair reel = 13 shares, #2 all-time). This is the default format.\n"
                "(B) HIDDEN GEM: a low-key spot most people don't immediately think of, with one "
                "genuinely cute signature item -> single-spot feature designed to blow it up (her "
                "Whipped fatcaron reel = biggest shares/saves win). The cuter and less-known, the "
                "better.\n\n"
                "Ranking priorities, in order: (1) cross-source consensus / clear buzz — when 2+ "
                "sources push the same item or it's plainly viral, that's the loudest signal and a "
                "ready-made single-item feature; (2) brand-new items and new openings (is_new); (3) seasonal "
                "items aligned with leading demand; (4) genuine cuteness + a curiosity gap; "
                "(5) high emphasis. Every candidate needs a scroll-stopping hook (sentence case, no "
                "clickbait caps) and a ONE-LINE storyline: reel format + angle in ~12 words or "
                "fewer (e.g. 'single-item feature — slice the reveal, lean into the mochi pull'). "
                "Julie skims on her phone; no production instructions, no filming tips. Map each "
                "to exactly one slot. Aim for ~6-10 candidates with slot variety. Keep hooks warm "
                "and specific, not tech-coded or hype-y. Skip anything that reads as a chain, "
                "big-box, or corporate — favor the small and independent."
            ),
            "cache_control": {"type": "ephemeral"},
        }
    ]
    user = (
        f"LEADING SEASONAL KEYWORDS (lead the curve): {', '.join(seasonal_keywords) or 'none'}\n\n"
        f"OBSERVED ITEMS ({len(aggregated)}):\n{json.dumps(aggregated, ensure_ascii=False, indent=1)}\n\n"
        "Call submit_digest exactly once."
    )
    resp = client.messages.create(
        model=model,
        max_tokens=4000,
        system=system,
        tools=[_DIGEST_TOOL],
        tool_choice={"type": "tool", "name": "submit_digest"},
        messages=[{"role": "user", "content": user}],
    )
    args = _tool_input(resp, "submit_digest")
    if args is None:
        raise RuntimeError("build_digest: model did not call submit_digest")
    return args
