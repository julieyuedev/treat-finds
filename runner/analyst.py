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

# G/A/I from project_jellieglass_ig: Growth = grocery/chain viral find,
# Income = local tagged find, Authority = ranking/pairing/opinion.
SLOT_GUIDE = (
    "growth = grocery or national-chain viral find (Thu, highest reach); "
    "income = local Cedar Park/Lakeline tagged find (Tue, brand portfolio); "
    "authority = ranking / pairing / opinion POV (Fri, save-bait)."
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
            "summary": {"type": "string", "description": "2-3 sentences: the headline of what's worth filming this cycle."},
            "candidates": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "name": {"type": "string"},
                        "slot": {"type": "string", "enum": ["growth", "authority", "income"]},
                        "hook": {"type": "string", "description": "Scroll-stopping first on-screen line. Sentence case."},
                        "storyline": {"type": "string", "description": "1-2 sentence reel angle/story."},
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
                "You extract concrete, named food/treat products from a source's content. "
                "Only real products a customer could buy or a post is showcasing — skip "
                "navigation, marketing slogans, store hours, and generic category words. "
                "Prefer specific names ('Sakura Matcha Cream Puff') over generic ('cream puff'). "
                "Set emphasis high for hero/banner/pinned/repeated items. Mark is_seasonal only "
                "when the name or context signals a limited/seasonal release. Preserve any image_url "
                "and permalink you see verbatim. If nothing qualifies, return an empty list."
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
                "You are the content scout for @jellieglass, a lattes + treats IG account in the "
                "Cedar Park / Lakeline (ATX) area. From a list of treats observed across sources, "
                "pick and rank the best reel candidates for this posting cycle.\n\n"
                f"SLOTS: {SLOT_GUIDE}\n\n"
                "Ranking priorities, in order: (1) cross-source consensus — when 2+ sources push the "
                "same item/flavor, that's the loudest signal and a ready-made Authority ranking; "
                "(2) brand-new items (is_new); (3) seasonal items aligned with leading demand; "
                "(4) high emphasis. Every candidate needs a scroll-stopping hook (sentence case, no "
                "clickbait caps) and a concrete reel storyline. Map each to exactly one slot. "
                "Aim for ~6-10 candidates with slot variety. Keep hooks warm and specific, not "
                "tech-coded or hype-y."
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
