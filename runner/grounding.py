"""Deterministic grounding guard — the v1 correctness floor.

The Haiku extractor can hallucinate items that aren't actually in a source's
content (the failure that erodes trust fastest: a treat that isn't really at the
store). This guard drops any extracted item whose name doesn't sufficiently
appear in the source's raw text. Pure string matching — no LLM call, no cost.

It is intentionally lenient: the goal is to catch invented items, not to police
wording. An item passes if its full name is a substring of the source text, OR
if enough of its significant tokens appear. Dropped names are returned so the
runner can log them into the digest's audit trail (mirrors market-insights'
__injection_drops).
"""
from __future__ import annotations

import re

# Tokens too generic to count as evidence of grounding.
_STOP = {
    "the", "a", "an", "and", "or", "with", "of", "de", "la", "le", "du", "des",
    "for", "in", "on", "new", "fresh", "our", "your", "special", "limited",
}


def _tokens(s: str) -> list[str]:
    return [t for t in re.split(r"[^a-z0-9]+", s.lower()) if len(t) > 2 and t not in _STOP]


def is_grounded(name: str, raw_lower: str, threshold: float = 0.6) -> bool:
    name = (name or "").strip()
    if not name:
        return False
    if name.lower() in raw_lower:
        return True
    toks = _tokens(name)
    if not toks:
        # Name is all stopwords/short bits — nothing meaningful to verify; keep.
        return True
    hits = sum(1 for t in toks if t in raw_lower)
    return hits / len(toks) >= threshold


def filter_grounded(
    items: list[dict], raw_text: str, threshold: float = 0.6
) -> tuple[list[dict], list[str]]:
    """Return (kept_items, dropped_names)."""
    raw_lower = (raw_text or "").lower()
    kept: list[dict] = []
    dropped: list[str] = []
    for it in items:
        name = it.get("name", "")
        if is_grounded(name, raw_lower, threshold):
            kept.append(it)
        else:
            dropped.append(name)
    return kept, dropped
