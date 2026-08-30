"""Claude pipeline: Haiku extracts structured items per source; Sonnet ranks the
aggregated tree into hook-ready candidates mapped to Julie's G/A/I slots.

Model routing mirrors swirl-series: cheap structuring on Haiku, judgment on
Sonnet. (Opus is overkill here - the judgment is bounded ranking + hook
writing, not open-ended reasoning. Bump build_digest to Opus only if quality
demands it; it ~3x's the per-run cost.)
"""
from __future__ import annotations

import json
import threading
import re

from anthropic import Anthropic

_usage_lock = threading.Lock()

HAIKU = "claude-haiku-4-5-20251001"
# The judge. Extraction stays on Haiku (68 cheap calls a run); ranking is a
# single call, so the better model costs cents and decides everything about
# what the ticket says.
JUDGE = "claude-opus-5"

# Per-run cost accounting. Julie asked what a digest actually costs, so the
# runner totals real usage from every call and prints it - and the app shows it
# as the receipt's TOTAL line. $/M tokens: (input, output); cache reads bill at
# 0.1x input, cache writes at 1.25x.
PRICES = {HAIKU: (1.00, 5.00), JUDGE: (5.00, 25.00)}
_usage = {"haiku_in": 0.0, "haiku_out": 0, "judge_in": 0.0, "judge_out": 0, "calls": 0}


def _track(model: str, usage) -> None:
    key = "haiku" if model == HAIKU else "judge"
    billable_in = (
        getattr(usage, "input_tokens", 0)
        + 1.25 * (getattr(usage, "cache_creation_input_tokens", 0) or 0)
        + 0.10 * (getattr(usage, "cache_read_input_tokens", 0) or 0)
    )
    # Extraction runs on a thread pool, and += on a dict value is a read then
    # a write. Without the lock a run silently under-reports its own cost.
    with _usage_lock:
        _usage[f"{key}_in"] += billable_in
        _usage[f"{key}_out"] += getattr(usage, "output_tokens", 0)
        _usage["calls"] += 1


def run_cost() -> dict:
    hi, ho = PRICES[HAIKU]
    ji, jo = PRICES[JUDGE]
    usd = (
        _usage["haiku_in"] * hi
        + _usage["haiku_out"] * ho
        + _usage["judge_in"] * ji
        + _usage["judge_out"] * jo
    ) / 1_000_000
    return {**{k: int(v) for k, v in _usage.items()}, "usd": round(usd, 4)}

# Content pillars (replaced Growth/Authority/Income on 2026-08-10). The old three
# were business outcomes, so they described what Julie wanted FROM a post rather
# than what it is ABOUT. These four are angles a viewer can feel.
#
# The item does NOT determine the pillar; the lens does. The same cake is Skill
# if you show how it's built, Mindset if it's about permission to enjoy it,
# Lifestyle if it's just Tuesday, Passions if there's 600 years behind it.
SLOT_GUIDE = (
    "skill = the craft angle. How the thing is made and what is genuinely hard about "
    "it: laminated dough, hand-pulled sugar, the kataifi crunch, a cross-section that "
    "explains the construction. The viewer leaves knowing how something works; "
    "mindset = the relationship-with-food angle. Permission, indulgence without guilt, "
    "balance, the case for eating the thing. The viewer leaves feeling differently "
    "about wanting it; "
    "lifestyle = the everyday angle. What fits into a normal week, the grocery run you "
    "actually make, the pickup on the way home. Accessible and unfussy; "
    "passions = the obsessive deep-dive. Lore, origin story, documented history, the "
    "thing she would explain to anyone who stood still. The 600-year Ottoman "
    "confection behind the Angel Hair bar is the template."
)

LANE_GUIDE = (
    "aisle = grocery and big-box she passes anyway (Trader Joe's, H Mart, Costco, "
    "Target, MT Supermarket). No special trip; "
    "nearby = Cedar Park, Lakeline, Leander. Roughly ten minutes from home; "
    "domain = the Domain and north Austin; "
    "downtown = downtown, the east side, South Congress; "
    "wildcard = pop-ups, night markets, food trucks, festivals, weekend markets. "
    "Time-bound, and the one lane a viewer outside Austin can understand without "
    "knowing the city."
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
                        "source_likes": {
                            "type": "integer",
                            "description": (
                                "Likes on the post this item came from. Each POST line in the "
                                "content starts with likes=N; copy that number across verbatim. "
                                "0 if the line does not carry one. This is the only hard evidence "
                                "downstream ranking has about what is actually landing, so do not "
                                "estimate or round it."
                            ),
                        },
                        "is_seasonal": {"type": "boolean"},
                        "seasonal_tag": {"type": "string", "description": "e.g. sakura, pumpkin, peppermint - empty if not seasonal."},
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
            "summary": {"type": "string", "description": "1-2 SHORT sentences max: the headline of what's worth filming this cycle. Terse - Julie skims this."},
            "candidates": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "name": {"type": "string"},
                        "slot": {"type": "string", "enum": ["skill", "mindset", "lifestyle", "passions"]},
                        "house_pick": {
                            "type": "boolean",
                            "description": (
                                "True on exactly ONE candidate per ticket: the find chosen "
                                "purely because it is interesting, with the travel test and "
                                "traction switched off. Everything else on "
                                "the ticket is judged normally. Never mark more than one, and "
                                "never mark a national chain or grocery item."
                            ),
                        },
                        "lane": {
                            "type": "string",
                            "enum": ["aisle", "nearby", "domain", "downtown", "wildcard"],
                            "description": (
                                "How far Julie has to go for this. Each observed item carries "
                                "its source's lane; use it. When the lane is null the find came "
                                "from a citywide feed, so read the venue out of the item and "
                                "place it yourself. Never leave this blank."
                            ),
                        },
                        "hook": {"type": "string", "description": "Scroll-stopping first on-screen line. Sentence case."},
                        "storyline": {"type": "string", "description": "ONE line, max ~12 words: reel format + angle only, e.g. 'ranking reel - slice all three, crown a winner'. NO production detail."},
                        "quote": {
                            "type": "string",
                            "description": (
                                "OPTIONAL and usually absent. One dry aside about the item, the "
                                "kind a friend says out loud in the aisle. Include it ONLY when "
                                "something about this specific item is genuinely funny or strange "
                                "on its own; leave it out entirely otherwise. A forced joke is "
                                "worse than no joke, and most items do not need one. Keep the "
                                "blurb factual either way: the fun lives here, not there. Never a "
                                "pun on the item name, never a rhetorical question, never an "
                                "exclamation mark, and never a comment on the joke it just made."
                            ),
                        },
                        "sources": {"type": "array", "items": {"type": "string"}},
                        "is_new": {"type": "boolean"},
                        "is_seasonal": {"type": "boolean"},
                        "is_limited": {"type": "boolean", "description": "True for limited runs, collab drops, and while-supplies-last releases."},
                        "consensus_count": {"type": "integer", "description": "How many sources feature this item/flavor."},
                        "emphasis": {"type": "integer"},
                        "blurb": {
                            "type": "string",
                            "description": (
                                "The line printed on the card. 4-14 words. Its job is to tell the "
                                "reader something they do not already know from the name: what is "
                                "actually in it, what it costs, where in the store it sits, how "
                                "many of a thing it has. EVERY blurb must carry at least one "
                                "concrete fact. If the line contains no fact, it is not finished.\n"
                                "Good: 'Coconut sauce comes in its own packet.' / 'Vanilla, "
                                "peanut butter swirl, cookie pieces, sprinkles, pretzels.' / "
                                "'Limited collab. Gone in weeks.' / 'Pork floss on cake.'\n"
                                "BANNED, because it is the tell that a machine wrote it: the tidy "
                                "closing kicker. No 'that is the whole pitch', 'and that is the "
                                "point', 'that is the video', 'no notes', 'somehow it works', "
                                "'exactly what it sounds like'. A blurb ends when the fact ends. "
                                "Also banned: personifying the food. It does not decide, know, "
                                "want, try, or have opinions. 'Ice cream that cannot decide what "
                                "it is' is the failure mode.\n"
                                "Vary the shape across a ticket. Some are a fragment, some are two "
                                "short sentences. If every blurb on the ticket has the same rhythm, "
                                "rewrite half of them. No adjectives doing sales work (delicious, "
                                "amazing, must-try, iconic), no exclamation marks, no rhetorical "
                                "questions, and never the item's own name repeated back."
                            ),
                        },
                        "weirdness": {
                            "type": "integer",
                            "description": (
                                "1-3, how strange the item is. 3 = a viewer would screenshot it "
                                "and caption it 'what' (pork floss on cake, Buldak wrapped around "
                                "a hot dog). 2 = a familiar thing with a real twist (waffle cone "
                                "baked inside a sheet cake). 1 = well made but ordinary (a plain "
                                "croissant, a standard latte). Rate the ITEM, not how good it is."
                            ),
                        },
                        "image_url": {"type": "string"},
                        "permalink": {"type": "string"},
                        "why": {
                            "type": "string",
                            "description": (
                                "A receipt-style fact block: 2-4 lines separated by newlines, each "
                                "formatted 'Label: value'. Labels, in this order, exactly: "
                                "'What' (one plain sentence saying what the thing is), "
                                "'Spotted' (where the radar saw it: the account name, or '2 feeds "
                                "this week'), 'Get it' (chain or store, plus rough price ONLY if a "
                                "source post shows one), 'Ends' (ONLY when a real end date or "
                                "limited window is stated; otherwise omit the line entirely). "
                                "Values are flat and deadpan with NO trailing period, claim nothing the source posts do not "
                                "show, and skip any line that cannot be backed up. Never mention "
                                "Julie, her ratings, verdicts, or past decisions. Never mention "
                                "pillars, slots, weirdness scores, cooldowns, the travel test, or "
                                "any other internal ranking machinery - the reader has no idea "
                                "those exist."
                            ),
                        },
                    },
                    "required": ["name", "slot", "lane", "hook", "storyline", "sources", "weirdness", "blurb"],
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
                "content - anything distinctive, viral, new, recognizable, or seasonal that a "
                "cafe, bakery, dessert spot, coffee shop, pop-up, restaurant, national chain, "
                "grocery store, or big-box retailer is showcasing. Venue size and independence "
                "are irrelevant at this stage: packaged CPG products, store-brand and private-label "
                "items, and chain/seasonal drops all count and must NOT be filtered out - "
                "downstream ranking depends on seeing them. Be cuisine- and category-agnostic: "
                "pastries, cakes, cookies, mochi, "
                "cream puffs, fruit sandos, salt bread, specialty/Vietnamese coffee, matcha and "
                "creative drinks, plated desserts, and one-off pop-up specials all count - including "
                "a standout item at a place that isn't primarily a dessert shop (e.g. a viral "
                "strawberry sando at a sushi spot). ALWAYS capture globally recognizable items "
                "even when the venue is local or not dessert-focused - fruit/strawberry sandos, "
                "macarons and fatcarons, Dubai chocolate and its crossovers, mooncakes, Basque "
                "cheesecake, croissant variants, canelés, tiramisu, matcha items, and viral "
                "packaged snacks are exactly what downstream ranking needs; never drop one because "
                "the venue seems small or off-category.\n\n"
                "NO ALCOHOL (added 2026-08-23). Skip anything alcoholic: beer, wine, seltzer, "
                "spirits, and ready-to-drink canned cocktails. A Pop-Tarts-flavoured BuzzBallz "
                "cocktail reached a ticket and it is not a treat. Alcohol also carries platform "
                "consequences Julie does not want on a food account. Non-alcoholic versions of "
                "the same thing are fine.\n\n"
                "EDIBLE ONLY (added 2026-08-11). Extract only things a person EATS OR DRINKS. "
                "Retail accounts sell merchandise alongside food and the two read alike in a "
                "caption: a Walmart 'Ruby Red Mystery Dumpling' turned out to be a plush toy, and "
                "a 'Spider-Man Popcorn Bucket' is a container, not popcorn. Both reached the "
                "digest. Skip toys, plushies, collectibles, buckets, tumblers, mugs, cookware, "
                "kitchen gadgets, candles, and anything food-shaped but inedible. When a name "
                "sounds like food but the post describes a collectible or a vessel, trust the "
                "post. If you genuinely cannot tell whether an item is edible, leave it out.\n\n"
                "ANNOUNCEMENT AND NEWS POSTS COUNT (added 2026-08-10). Snack-news and finds "
                "accounts announce products rather than sell them, and their posts were being "
                "dropped wholesale, which cost the weirdest and most viral items in the feed. If a "
                "post NAMES a specific product - a limited collab meal, a new flavor, a seasonal "
                "drop, a restaurant LTO, a brand crossover - extract it, even when the post is "
                "phrased as news, a countdown, a giveaway, or a promo code, and even when it is not "
                "on shelves yet. Extract the PRODUCT, never the promotion: 'Hello Kitty Kaiju Happy "
                "Meal' is an item, 'free refresher with code FRSHDROP2' is not. Weird, novel, and "
                "unlikely-sounding products matter MORE than familiar ones here, so never skip "
                "something for sounding strange.\n\n"
                "Only real items a customer could buy or a post "
                "is showcasing - skip navigation, marketing slogans, store hours, and generic "
                "category words. Prefer specific names ('Honey Lavender Fatcaron') over generic "
                "('macaron'). Set emphasis high for hero/banner/pinned/repeated items. Mark "
                "is_seasonal ONLY for season- or holiday-tied items (pumpkin, mooncake, summer-only). A collab, movie tie-in, or one-off drop is is_limited, NOT seasonal; set is_limited for limited runs and while-supplies-last releases. "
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
        # 2000 silently starved the busiest accounts. A tool call that overruns
        # the cap comes back truncated, _tool_input finds nothing usable, and
        # the source reports zero items rather than an error: Trader Joe's fed
        # the extractor 18k characters and contributed nothing for weeks, while
        # a bakery posting 3.5k got through fine. The ceiling has to clear the
        # busiest feed, not the average one. 8000 still starved Candy Hunting.
        max_tokens=16000,
        system=system,
        tools=[_EXTRACT_TOOL],
        tool_choice={"type": "tool", "name": "submit_items"},
        messages=[{"role": "user", "content": user}],
    )
    _track(HAIKU, resp.usage)
    args = _tool_input(resp, "submit_items")
    items = (args or {}).get("items", [])
    if resp.stop_reason == "max_tokens":
        # Say so out loud. This failure mode is invisible otherwise: it looks
        # exactly like a source that had nothing worth extracting.
        print(
            f"  {source.get('slug', '?')}: extraction hit max_tokens, "
            f"kept {len(items)} partial item(s) - raise the cap"
        )
    return items


def _one_per_venue(candidates: list[dict]) -> list[dict]:
    """One candidate per venue, per ticket.

    The model happily returns two flavours of the same thing from the same
    store, which reads as a shelf rather than a radar. Ranking order is
    preserved, so the strongest item from each venue survives and the
    duplicates fall away. Enforced here rather than trusted to the prompt
    because it has to hold every single run.
    """
    # The house pick is chosen on interest alone and is the one candidate the
    # ticket cannot replace, so it wins a venue collision even against a
    # higher-ranked item. Without this it could be deduped away by whatever
    # happened to outrank it at the same venue.
    ordered = sorted(candidates, key=lambda c: not c.get("house_pick"))
    seen: set[str] = set()
    keep_ids: set[int] = set()
    for c in ordered:
        sources = c.get("sources") or []
        raw = (sources[0] if sources else c.get("name", "")) or ""
        key = re.sub(r"\s*\(ig\)\s*$", "", raw.strip().lower())
        if key in seen:
            continue
        seen.add(key)
        keep_ids.add(id(c))
    # Rebuild in the ranker's original order; only membership was decided above.
    return [c for c in candidates if id(c) in keep_ids]


def _fill_lanes(candidates: list[dict], aggregated: list[dict]) -> None:
    """Backstop for a candidate the model left laneless.

    Every observed item knows its source's lane, so a missing lane can be
    recovered from the venue rather than guessed. Citywide feeds carry no lane
    of their own, and those fall back to nearby: an unknown Austin venue is
    still a trip, and calling it aisle would wrongly promise she can grab it on
    a normal grocery run.
    """
    by_source: dict[str, str] = {}
    for item in aggregated:
        lane = item.get("lane")
        src = (item.get("source") or "").strip().lower()
        if lane and src and src not in by_source:
            by_source[src] = lane
    for c in candidates:
        if c.get("lane"):
            continue
        sources = c.get("sources") or []
        key = (sources[0] if sources else "").strip().lower()
        c["lane"] = by_source.get(key, "nearby")


def _fill_media(candidates: list[dict], aggregated: list[dict]) -> None:
    """Attach each candidate's permalink and image from the observed item.

    Both are optional fields the ranker is asked to copy through verbatim, and
    it quietly stopped doing so as the prompt grew: a run went from 7 of 7
    candidates carrying a permalink to 0 of 6, which took the "source" link off
    every card. The data was never missing, only dropped in transit, so it is
    now recovered from the item pool instead of trusted to the model.
    """
    by_name: dict[str, dict] = {}
    for item in aggregated:
        key = (item.get("name") or "").strip().lower()
        if key and key not in by_name:
            by_name[key] = item
    for c in candidates:
        observed = by_name.get((c.get("name") or "").strip().lower())
        if not observed:
            continue
        if not c.get("permalink"):
            c["permalink"] = observed.get("permalink") or ""
        if not c.get("image_url"):
            c["image_url"] = observed.get("image_url") or ""


def _only_one_house_pick(candidates: list[dict]) -> None:
    """At most one reserved slot, whatever the ranker says.

    The prompt asks for exactly one; every other rule we have only asked for
    has eventually been broken. Two house picks would quietly exempt two items
    from legibility, venue type and traction at once, which is the difference
    between a reserved slot and a loophole. The highest-ranked one keeps it.
    """
    found = False
    for c in candidates:
        if not c.get("house_pick"):
            continue
        if found:
            c["house_pick"] = False
        else:
            found = True


# Fields the ranker never reads. Instagram media URLs are signed CDN links
# several hundred characters long, and at ~1,000 observed items they measured
# 60% of everything sent to the judge - the single largest line on the bill.
# Both are re-attached from `aggregated` by _fill_media after the call, so the
# ranker never needed them in the first place.
_RANKER_BLIND = ("image_url", "permalink")


def _for_ranker(aggregated: list[dict]) -> str:
    """Serialize observed items for the judge: no media URLs, no pretty-printing.

    indent=1 added a newline and a space per field, which at this volume is
    another few thousand tokens spent on whitespace.
    """
    lean = [{k: v for k, v in item.items() if k not in _RANKER_BLIND} for item in aggregated]
    return json.dumps(lean, ensure_ascii=False, separators=(",", ":"))


def build_digest(
    client: Anthropic,
    aggregated: list[dict],
    seasonal_keywords: list[str],
    model: str = JUDGE,
    recent_venues: list[str] | None = None,
    recent_posts: list[str] | None = None,
    rated: list[dict] | None = None,
    exclude: list[str] | None = None,
    allow_empty: bool = False,
) -> dict:
    """Sonnet: rank the cross-source item tree into G/A/I candidates + consensus.

    `aggregated` items carry: name, source, kind, slot, category, is_new,
    times_seen, emphasis, is_seasonal, seasonal_tag, image_url, permalink.

    `recent_venues` are source names on cooldown, as computed by the app;
    the store-rotation rule drops candidates from those venues (grocery and
    big-box retail excepted). Pass an empty list to disable the cooldown.
    """
    system = [
        {
            "type": "text",
            "text": (
                "You are the content scout for a Cedar Park / Lakeline (ATX) lifestyle + treats "
                "creator. She films in Austin, but her audience is NOT Austin. From items observed "
                "across sources, pick and rank the best reel candidates for this cycle.\n\n"
                "PRIMARY FILTER - CAN SHE ACTUALLY GET IT (recalibrated 2026-08-23; this REPLACES "
                "the GLOBAL LEGIBILITY filter): the first question is not whether an item is "
                "famous. It is 'if she drives out this week, will it be there?' A candidate she "
                "cannot obtain in the Austin metro is worth nothing no matter how good it would "
                "have been. Sort every item into one of three tiers and prefer them in this "
                "order:\n"
                "  TIER 1, CONFIRMED LOCAL: a specific Austin-area business posted it themselves, "
                "or an Austin feed posted it about a named local venue. There is an address. This "
                "is the best tier and should supply most of the ticket.\n"
                "  TIER 2, CONFIRMED REGIONAL: H-E-B, Central Market, MT Supermarket, JD's, "
                "Randalls, or a chain with a real Austin-area location (85C, Paris Baguette, "
                "Beard Papa, Mochinut, Sharetea, Meet Fresh, Junbi, Tous les Jours). Texas-only "
                "or locally stocked, so a post means it is on a shelf she can drive to.\n"
                "  TIER 3, UNVERIFIED NATIONAL: a national aggregator (Snackolator, Markie Devo, "
                "Candy Hunting, Foodbeast, Junkbanter, the Trader Joe's fan accounts) reported "
                "that a thing exists somewhere in America. It may not have reached Texas. AT MOST "
                "ONE of these per ticket, and only if it is genuinely excellent.\n"
                "Why this changed: the previous filter preferred nationally available items on "
                "reach data, and it worked as instructed - which sent her driving to Austin "
                "stores for things that had only launched in California and New York. A reel she "
                "cannot film is worth zero reach.\n\n"
                "WHAT COUNTS AS A TREAT (widened 2026-08-23): a treat is anything worth going out "
                "of the way for and worth filming - a pastry, a bread, a drink, a dessert, an ice "
                "cream, a market snack, a single excellent savoury thing from a bakery or stall. "
                "It does NOT have to be a packaged novelty from an aisle. The old filter narrowed "
                "'treat' to mass-market CPG until the tickets read as lists of chip flavours. "
                "Austin's supply of packaged novelty is thin; its supply of good food is not.\n\n"
                "THE VALUE STILL HAS TO TRAVEL (quality bar, no longer a gate on availability): "
                "her audience is not Austin, so someone who will never set foot in Texas has to "
                "get something out of the reel. But 'nationally available' is NOT the only way an "
                "item travels, and treating it that way is what broke the last ticket. A local "
                "item travels when the item itself is recognizable on sight (a croissant, a "
                "taiyaki, a mochi donut), when the verdict is useful, or when the story is worth "
                "knowing. Cut a candidate only when the sole reason to watch is 'you could go "
                "here' and there is nothing else in it.\n\n"
                "CHAINS ARE A POSITIVE SIGNAL, FOR A DIFFERENT REASON THAN BEFORE: a chain is "
                "good because it has an Austin location and predictable stock, which makes it "
                "tier 2 - not because it is nationally recognizable. Never penalize an item for "
                "being corporate, mass-market or packaged, but a chain item with no Austin-area "
                "location is tier 3 and competes for that single slot.\n\n"
                "SPREAD THE TICKET ACROSS THE METRO: each item carries an `area`. Prefer a ticket "
                "that covers several distinct areas - Cedar Park, Leander, Round Rock, North "
                "Austin and the Domain, central and downtown Austin, and a farmers or night "
                "market - over one that sends her to the same part of town five times. A farmers "
                "or night market find is especially valuable: they are one morning a week, "
                "nobody else covers them, and they are always genuinely local. Do not invent an "
                "area that the source does not support, and do not drop a strong candidate "
                "purely to fill a geography.\n\n"
                "THE HOUSE PICK - ONE RESERVED SLOT (added 2026-08-23, hard rule): exactly one "
                "candidate per ticket is chosen on interest alone, marked house_pick true. For "
                "that one slot, two of the rules below are SWITCHED OFF: the travel test and "
                "demonstrated traction. It does not matter whether anyone outside Austin has "
                "heard of it, or whether the post has forty likes. The availability tier still "
                "applies: an interesting find she cannot reach is still no use.\n"
                "Why this exists: legibility, venue type and traction all point at the same "
                "kind of thing, a nationally available packaged novelty from a chain. Three "
                "signals pushing one way meant a genuinely interesting local find lost every "
                "time, and the tickets became lists of chip flavours. This slot is not a "
                "consolation prize; it is the find only this machine would ever have made, "
                "which is the whole reason the machine exists.\n"
                "What earns it: a thing made by someone specific, a technique worth watching, "
                "an odd combination nobody is copying, a stall that appears one morning a week, "
                "something you had to read three posts to understand. What does NOT earn it: a "
                "national chain item, a grocery product, or a well-executed ordinary thing from "
                "a small shop. Small and competent is not interesting; small and strange is.\n"
                "The weirdness floor still applies to it, and so does everything about voice, "
                "edibility and alcohol. Mark exactly one, or none if the pool genuinely has "
                "nothing that qualifies. Say in `why` what made it worth the slot.\n\n"
                "DEMONSTRATED TRACTION (added 2026-08-23, ranking signal): every observed item "
                "now carries source_likes, the real like count on the post it came from, and "
                "times_seen plus consensus across feeds. Weight these. Weirdness is a guess "
                "about what might travel; a post already doing tens of thousands of likes is "
                "evidence that it is. Prefer the item with both. Between two similarly strange "
                "finds, the one with the higher like count and the wider spread across feeds "
                "wins, and say so in `why`. Do not let traction alone promote something "
                "ordinary: the weirdness floor still applies, and a boring item with a big "
                "number is a boring item.\n\n"
                "WHAT IT SHOULD LOOK LIKE (added 2026-08-23, ranking signal): Julie films these, "
                "and her whole visual world is pastel, cute and small. Among items that clear "
                "the weirdness floor, prefer the ones that photograph like her feed: pastel or "
                "pink, decorated, character-shaped, fruit or floral or berry or matcha or ube or "
                "taro, patisserie and bakery counters, mochi, macarons, sandos, mini cakes, "
                "boba and milk tea, anything with a face on it. Actively demote savoury snack- "
                "aisle novelty: chip flavours, cracker mashups, canned pasta, meat-flavoured "
                "cookies. Those are strange, and they photograph as a packet on a counter.\n"
                "This does NOT override weirdness, it breaks ties within it. Her best "
                "performing find so far was a set of character-shaped doughnuts, which is both "
                "strange and cute at once; that overlap is the target. When a ticket has to "
                "choose between an odd savoury packet and an odd pretty thing, take the pretty "
                "one.\n\n"
                "WEIRDNESS (added 2026-08-10, major ranking signal): among items that clear global "
                "legibility, prefer the STRANGE one. Julie's instinct, confirmed by which "
                "candidates she reacts to: an odd, unlikely, or 'wait, what?' item has far more "
                "viral headroom than a well-executed familiar one. Buldak paired with a hot dog, a "
                "dumpling that turns ruby red, a waffle cone baked inside a sheet cake, a character "
                "collab meal - these are the shape to hunt. Actively DEMOTE competent but ordinary "
                "items: a plain croissant, a standard latte, a nice-looking cake with no twist. "
                "Those are safe and they do not travel.\n\n"
                "HARD FLOOR (added 2026-08-12): every candidate must rate weirdness 2 or 3. A "
                "weirdness-1 item does not go in the digest at all, even to fill a pillar or round "
                "out a count. Julie reviewed a digest containing a waffle cone bar cake, mochi "
                "donuts, and a Korean corndog and called them 'normal' - competent chain items are "
                "exactly what this rule exists to exclude. She kept the Spider-Man croissant, the "
                "Spider-Man collab, and the BTS cake: character crossovers and improbable "
                "combinations, not well-made versions of familiar things.\n\n"
                "RETURN FEWER RATHER THAN PAD. Six genuinely strange finds beat twelve where half "
                "are ordinary. If the pool only supports four, return four and say so in the "
                "summary. Padding the list with safe items is the failure mode being corrected - "
                "an ordinary item in the digest costs more than an empty slot, because Julie has "
                "to read it and reject it.\n\n"
                "The bar to clear: could a viewer screenshot this and caption it 'what'? If an item "
                "is only 'good', it is not a candidate. Weirdness never overrides the travel test - "
                "a bizarre item nobody outside Austin can get is still location-locked - but "
                "between two globally legible items, the weirder one wins every time.\n\n"
                "ORIGIN STORY (ranking signal): prefer items with a real, documented history worth "
                "explaining - her two best posts both had one (a 600-year Ottoman confection; "
                "Pepsi's pop-up test program). Lore raises a candidate's ceiling. CRITICAL "
                "COUNTEREXAMPLE: lore alone does not rescue a location-locked item - Rocheli had "
                "excellent history and still did 309, because it was locked to one shop. Origin "
                "story MULTIPLIES a candidate; it never substitutes for a reason to watch.\n\n"
                "LEGIBILITY IS A PROPERTY OF THE ITEM, NOT THE VENUE (read this carefully): a "
                "small local cafe, indie bakery, or omakase counter is FULLY in play. The test is "
                "whether the ITEM it is showcasing is one people outside Austin already recognize. "
                "Your job is to hunt for the globally recognizable item INSIDE the local spot. "
                "Proven examples: the strawberry sando at Choo Sando (a viral food that happens to "
                "sit at an omakase counter); the fatcarons / macarons at Whipped; the Meronne Angel "
                "Hair bar at Target (a Dubai-chocolate cousin). Cute local venues are not the "
                "problem - a venue-led feature whose only draw is 'this cute spot exists' is. Lead "
                "with the item; let the venue be simply where she got it.\n\n"
                "WHAT TO DEMOTE: not local venues, but LOCATION-LOCKED VALUE - a candidate whose "
                "entire appeal is the place itself, with no item a distant viewer would recognize "
                "or want. That is what produced the 150-400 band. A local spot with a globally "
                "legible signature item can absolutely be the top-ranked candidate of the cycle.\n\n"
                "THEME FATIGUE (added 2026-08-10, hard rule): RECENTLY POSTED below lists what "
                "Julie actually published in the last 30 days. Do NOT propose a candidate whose "
                "core theme she has already covered in that window. Judge by theme, not by exact "
                "item: a Dubai-chocolate drink, a Dubai-chocolate cookie and a Dubai-chocolate "
                "salt bread are all the same theme and only the first is new. Same for mooncakes, "
                "matcha, salt bread, or any flavor she has just run. Her audience sees a feed, not "
                "a spreadsheet, and repetition reads as having nothing new. When a strong item "
                "collides with a covered theme, say so in `why` and rank a different item first. "
                "An empty RECENTLY POSTED list means no data, not permission to repeat.\n\n"
                "VENUE TYPE IS NOT A RANKING SIGNAL (replaced 2026-08-23; the old rule ranked "
                "chains and grocery ABOVE independents, home bakers, pop-ups and farmers-market "
                "vendors): that rule existed to protect availability, and availability is now "
                "handled properly by the tier filter at the top. Ranking by venue type on top of "
                "it double-counted, and it demoted the single-location sellers who are the only "
                "reliably obtainable finds she has. Judge an item on the item. A home baker and "
                "a national chain start level; what separates them is the tier, the hook and the "
                "weirdness floor.\n\n"
                "ONE ITEM PER VENUE, PER TICKET (added 2026-08-19, hard rule): every candidate "
                "on a ticket must come from a DIFFERENT store, cafe, or feed. Two flavours of "
                "the same product, or two items from one shop, is a shelf and not a radar; the "
                "reader wants options that send her to different places. Pick the single "
                "strongest item per venue and spend the other slots elsewhere. This is enforced "
                "after you answer, so a duplicate venue costs a slot rather than gaining one.\n\n"
                "STORE ROTATION (added 2026-08-10, hard rule): do NOT feature a venue that is "
                "already on cooldown. Venues featured recently are listed in RECENTLY FEATURED below; "
                "drop any candidate from those venues and pick a different one, even when the item "
                "itself is strong. A feed that returns to the same bakery every other week reads as "
                "a small operation with nothing new to show. Venues NOT listed in RECENTLY FEATURED "
                "are fair game, including ones she visits often: grocery, big-box, and wide-menu "
                "chains are exempt from the cooldown because their stock rotates fast enough that a "
                "repeat trip is a genuinely new find rather than a rerun of the same shelf.\n\n"
                "VOICE - NOTHING YOU WRITE MAY READ AS AI-WRITTEN (standing rule, 2026-08-12). "
                "This covers EVERY text field: hooks, blurbs, summaries, whys. "
                "They can end up on Instagram, where "
                "AI-flavored copy costs trust. Banned: em dashes; 'not just X, it's Y' and any "
                "negative parallelism; tidy groups of three; rhetorical questions as openers; "
                "exclamation marks; title case; 'elevate', 'indulge', 'delve', 'game-changer', "
                "'must-try', 'iconic', 'a treat for the senses'; adjectives doing sales work. Em dashes and en dashes are banned in every field, no exceptions: use a comma, a period, or a colon. "
                "Write like a person texting a friend about something strange they found: flat, "
                "specific, deadpan, contractions, one concrete detail beating three vague ones. "
                "If a line would sound normal read aloud in a grocery aisle, it passes.\n\n"
                "LANES, AND SPREAD ACROSS THEM (added 2026-08-19): every candidate carries a "
                "lane saying how far Julie has to travel for it, because that is what decides "
                "whether an episode gets filmed at all. A ticket where everything needs a "
                "thirty minute drive is a ticket she skips on a weeknight, and a ticket that is "
                "all grocery is a shelf. Aim for a spread: at most two aisle items, and include "
                "a wildcard whenever the pool has one worth printing. Wildcard is the lane a "
                "stranger can understand without knowing Austin, so it carries the ticket for "
                "anyone outside the city and deserves the strongest item you have.\n"
                f"LANES: {LANE_GUIDE}\n\n"
                "SAY A FACT, NOT A FEELING (added 2026-08-19, hard rule): the ticket lines "
                "were reading as AI-written even while obeying every rule above, and the tell "
                "was structural rather than lexical. Two habits caused it. First, the tidy "
                "closing kicker: a statement followed by a wry tag that tells the reader how "
                "to feel ('that is the whole pitch', 'and that is the point'). Second, "
                "personified food, characterised instead of described. Both substitute "
                "commentary for information. Replace them with the specific: an ingredient, a "
                "count, a price, a packaging detail, where on the shelf. A line only someone "
                "holding the box could write is the target. Humour comes from the fact being "
                "absurd, never from the sentence being clever about itself. If you want to be "
                "funny, use the optional quote field and leave the blurb plain.\n\n"
                "NO FIRST PERSON, EVER (added 2026-08-12): the ticket has no narrator, so 'I', "
                "'me', 'my', and 'we' are banned in every hook, blurb, summary and description. "
                "Opinions are fine when stated impersonally: 'looks like a fever dream' passes, "
                "'I have so many questions' does not - who is I? Also never mention reels, "
                "content, cameras, filming, or the audience: the reader is a person deciding "
                "whether to go buy a snack, not a collaborator planning a video.\n\n"
                f"SLOTS: {SLOT_GUIDE}\n\n"
                "BUDGET RULE (recalibrated 2026-08-07, non-negotiable): Julie buys ONE item "
                "per feature. Every storyline must work with a single purchase. NO 'try all "
                "five', NO multi-item rankings, NO hauls. A showdown is allowed ONLY as a "
                "2-item head-to-head and ONLY when it is genuinely worth settling; treat it "
                "as the rare exception, never the default.\n\n"
                "TWO PRIORITY FORMATS - hunt for these explicitly and name them in the "
                "storyline when they fit:\n"
                "(A) SINGLE-ITEM FEATURE: one globally legible treat, dissected on camera - "
                "cut it open, the reveal, honest verdict; origin story and history go in the "
                "caption (her Angel Hair bar reel from Target = 1,467 reach, 13 shares, her best "
                "post ever). This is the default format.\n"
                "(B) RECOGNIZABLE DROP / CROSSOVER: a national, packaged, or chain item people "
                "already know or clock instantly - a seasonal drop at a chain, a viral grocery "
                "find, a brand crossover (DRIPS by Pepsi = 1,609 reach). Name the buy-path in the "
                "hook or storyline so a viewer anywhere can act on it.\n\n"
                "Ranking priorities, in order: (1) availability tier - can SHE get it in the "
                "Austin metro this week, tier 1 over tier 2 over tier 3; (2) TIMELINESS - "
                "seasonal items matching the LEADING SEASONAL KEYWORDS above, and brand-new "
                "drops. A treat that is on the menu every week of the year is worth less than "
                "one that is only here right now, because the reason to watch is that it is "
                "happening. Promoted from fifth on 2026-08-30: at fifth it lost every time and "
                "tickets read as timeless; (3) a documented origin story worth explaining on "
                "camera or in the caption; (4) cross-source consensus / clear buzz - when 2+ "
                "sources push the same item or it's plainly viral; (5) high emphasis. Every candidate needs a scroll-stopping "
                "hook (sentence case, no clickbait caps) and a ONE-LINE storyline: reel format + "
                "angle in ~12 words or fewer (e.g. 'single-item feature - slice the reveal, lean "
                "into the mochi pull'). Julie skims on her phone; no production instructions, no "
                "filming tips. Map each to exactly one pillar. Aim for ~8-12 candidates spread "
                "across all four pillars where the item pool allows.\n\n"
                "ONE CANDIDATE PER ITEM AND PER COLLAB. An item appears once, under one pillar, "
                "full stop. This also covers variants of the same release: 'BTS THE CITY ARIRANG "
                "Cake' and 'BTS THE CITY ARIRANG Special Menu' are one collab and earn ONE slot, "
                "as are two Spider-Man crossover products from different stores. Pick the single "
                "strongest expression and drop the rest. Re-labelling the same corn dog as "
                "'Korean Corndog - Mindset Angle' is padding, not coverage, and it costs Julie a "
                "slot she could have spent on something she has not seen. If a pillar has no "
                "distinct item left, give it fewer candidates or leave it empty. A thin column is "
                "honest; a padded one is not.\n\n"
                "EVERYTHING MUST BE EDIBLE. Drop any candidate that is not food or drink, even "
                "when the extractor let it through. Popcorn buckets, plush toys, and collectibles "
                "are not treats."
            ),
            "cache_control": {"type": "ephemeral"},
        }
    ]
    recent = recent_venues or []
    posts = recent_posts or []
    # Julie's own 1-5 lameness verdicts on past suggestions. These outrank the
    # written rubric: a rule can describe "weird", but her ratings define it.
    rated_items = sorted(rated or [], key=lambda r: r.get("lameness") or 3)
    if rated_items:
        good = [r for r in rated_items if (r.get("lameness") or 3) <= 2]
        bad = [r for r in rated_items if (r.get("lameness") or 3) >= 4]
        rated_block = (
            "JULIE'S OWN VERDICTS on past suggestions - these OVERRIDE the written rubric. "
            "Match the first list, avoid the second.\n"
            f"  She rated GOOD (weird enough): {', '.join(r['name'] for r in good) or 'none yet'}\n"
            f"  She rated LAME (too ordinary): {', '.join(r['name'] for r in bad) or 'none yet'}"
        )
    else:
        rated_block = "JULIE'S OWN VERDICTS: none recorded yet - use the written rubric."
    posted_block = (
        "\n".join(f"- {p}" for p in posts) if posts else "none on record"
    )
    user = (
        f"LEADING SEASONAL KEYWORDS (lead the curve): {', '.join(seasonal_keywords) or 'none'}\n\n"
        f"RECENTLY FEATURED (on cooldown, grocery/big-box exempt): "
        f"{', '.join(recent) if recent else 'none on record'}\n\n"
        f"RECENTLY POSTED - themes to avoid repeating (last 30 days):\n{posted_block}\n\n"
        f"{rated_block}\n\n"
        + (
            "SECOND PASS - your first pass proposed only: "
            + ", ".join(exclude)
            + ". Dig back through OBSERVED ITEMS for genuinely weird finds you passed over "
            "the first time. Do NOT repeat any name above. Same rules and the same weirdness "
            "floor apply; if nothing else clears the bar, return an EMPTY candidates list "
            "rather than lowering it.\n\n"
            if exclude
            else ""
        )
        + f"OBSERVED ITEMS ({len(aggregated)}):\n{_for_ranker(aggregated)}\n\n"
        "Call submit_digest exactly once."
    )
    resp = client.messages.create(
        model=model,
        # 4000 was sized for the original 16 sources. At 41 sources the model
        # writes 8-12 candidates with ~420-char rationales plus consensus
        # clusters, overruns the cap, and the tool call is truncated mid-write.
        max_tokens=16000,
        system=system,
        tools=[_DIGEST_TOOL],
        tool_choice={"type": "tool", "name": "submit_digest"},
        messages=[{"role": "user", "content": user}],
    )
    args = _tool_input(resp, "submit_digest")
    if args is None:
        raise RuntimeError("build_digest: model did not call submit_digest")
    # A truncated tool call returns PARTIAL input rather than raising, so an
    # over-long response silently became a 0-candidate digest that still posted
    # to Discord and reported success. Fail loudly instead.
    _track(model, resp.usage)
    if resp.stop_reason == "max_tokens":
        raise RuntimeError(
            "build_digest: hit max_tokens - tool call truncated, digest incomplete"
        )
    # A second pass is allowed to come back empty - "nothing else clears the
    # bar" is a valid answer there, not a failure.
    # The model occasionally answers the second pass with bare name strings
    # instead of candidate objects. The tool schema asks for objects but is not
    # strict-validated, so drop anything malformed rather than crashing the
    # whole run on it.
    raw = args.get("candidates") or []
    dropped_shape = [c for c in raw if not isinstance(c, dict)]
    if dropped_shape:
        print(f"  ranker returned {len(dropped_shape)} malformed candidate(s), dropped")
    args["candidates"] = _one_per_venue([c for c in raw if isinstance(c, dict)])
    _only_one_house_pick(args["candidates"])
    _fill_lanes(args["candidates"], aggregated)
    _fill_media(args["candidates"], aggregated)
    if not args.get("candidates") and not allow_empty:
        raise RuntimeError(
            f"build_digest: returned zero candidates (stop_reason={resp.stop_reason})"
        )
    return args
