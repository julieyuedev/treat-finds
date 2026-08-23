"""The rules that shape a finished ticket: cooldown, lane cap, second pass.

These ran as closures inside main() until they had tests, which meant the only
way to exercise them was to pay for a full digest and read the log.
"""
from __future__ import annotations

import runner


# ----------------------------------------------------------- venue cooldown
def test_drop_benched_removes_a_candidate_from_a_venue_just_filmed():
    """The prompt states this rule and the ranker broke it anyway.

    On 2026-08-11 it returned an 85C item while 85C was benched, which is why
    the cooldown is enforced in code rather than asked for in the prompt.
    """
    cands = [
        {"name": "Taro Bun", "sources": ["85C Bakery"]},
        {"name": "Peach Pie", "sources": ["Quack's Bakery"]},
    ]
    kept, cut = runner.drop_benched(cands, ["85C Bakery"])
    assert [c["name"] for c in kept] == ["Peach Pie"]
    assert len(cut) == 1 and "Taro Bun" in cut[0]


def test_drop_benched_matches_any_of_a_candidates_sources():
    """A consensus candidate carries several sources; one benched is enough."""
    cands = [{"name": "Matcha", "sources": ["Junbi (brand)", "Junbi Cedar Park"]}]
    kept, cut = runner.drop_benched(cands, ["Junbi Cedar Park"])
    assert kept == [] and len(cut) == 1


def test_drop_benched_is_a_noop_with_nothing_on_cooldown():
    cands = [{"name": "A", "sources": ["S"]}]
    kept, cut = runner.drop_benched(cands, [])
    assert kept == cands and cut == []


def test_drop_benched_does_not_mutate_its_input():
    cands = [{"name": "A", "sources": ["S"]}]
    runner.drop_benched(cands, ["S"])
    assert len(cands) == 1


def test_drop_benched_tolerates_a_candidate_with_no_sources():
    kept, cut = runner.drop_benched([{"name": "Orphan"}], ["Some Venue"])
    assert [c["name"] for c in kept] == ["Orphan"]


# ----------------------------------------------------------------- lane cap
def test_apply_lane_cap_holds_the_aisle_lane_to_four():
    cands = [{"name": f"aisle{i}", "lane": "aisle"} for i in range(6)]
    kept, cut = runner.apply_lane_cap(cands)
    assert len(kept) == runner.AISLE_CAP
    assert cut == ["aisle4", "aisle5"]


def test_apply_lane_cap_keeps_the_highest_ranked_aisle_items():
    cands = [{"name": f"aisle{i}", "lane": "aisle"} for i in range(6)]
    kept, _ = runner.apply_lane_cap(cands)
    assert [c["name"] for c in kept] == ["aisle0", "aisle1", "aisle2", "aisle3"]


def test_apply_lane_cap_leaves_other_lanes_alone():
    cands = [{"name": f"near{i}", "lane": "nearby"} for i in range(9)]
    kept, cut = runner.apply_lane_cap(cands)
    assert len(kept) == 9 and cut == []


def test_apply_lane_cap_exempts_the_house_pick():
    """Losing the reserved slot to a lane cap would defeat reserving it."""
    cands = [{"name": f"aisle{i}", "lane": "aisle"} for i in range(6)]
    cands.append({"name": "taiyaki stall", "lane": "wildcard", "house_pick": True})
    kept, _ = runner.apply_lane_cap(cands)
    assert any(c.get("house_pick") for c in kept)


def test_apply_lane_cap_exempts_a_house_pick_even_in_the_aisle_lane():
    """It is never grocery by definition, but guard it rather than assume."""
    cands = [{"name": f"aisle{i}", "lane": "aisle"} for i in range(5)]
    cands.append({"name": "odd grocery find", "lane": "aisle", "house_pick": True})
    kept, cut = runner.apply_lane_cap(cands)
    assert "odd grocery find" not in cut
    assert any(c.get("house_pick") for c in kept)


def test_apply_lane_cap_does_not_backfill_a_thin_ticket():
    """A thin ticket is honest information about the source mix."""
    cands = [{"name": "a", "lane": "aisle"}, {"name": "b", "lane": "nearby"}]
    kept, _ = runner.apply_lane_cap(cands)
    assert len(kept) == 2


# ------------------------------------------------------------- second pass
def test_merge_second_pass_dedupes_across_the_two_answers():
    """The ranker enforces one item per venue within a single answer.

    The second pass is a separate answer, so appending it reintroduced
    duplicates: a ticket shipped with Beard Papa's twice this way.
    """
    existing = [{"name": "Spicy Puff", "sources": ["Beard Papa's"]}]
    new = [{"name": "Matcha Puff", "sources": ["Beard Papa's"]}, {"name": "Pie", "sources": ["Quack's"]}]
    merged = runner.merge_second_pass(existing, new)
    assert [c["name"] for c in merged] == ["Spicy Puff", "Pie"]


def test_merge_second_pass_holds_the_ticket_to_its_limit():
    existing = [{"name": f"x{i}", "sources": [f"s{i}"]} for i in range(14)]
    merged = runner.merge_second_pass(existing, [])
    assert len(merged) == runner.TICKET_LIMIT


def test_merge_second_pass_rescues_a_house_pick_past_the_cutoff():
    existing = [{"name": f"x{i}", "sources": [f"s{i}"]} for i in range(14)]
    existing.append({"name": "one-morning bakery", "sources": ["Onue"], "house_pick": True})
    merged = runner.merge_second_pass(existing, [])
    assert len(merged) == runner.TICKET_LIMIT
    assert any(c.get("house_pick") for c in merged)
    assert merged[-1]["name"] == "one-morning bakery"


def test_merge_second_pass_leaves_a_house_pick_already_inside_the_cutoff_in_place():
    existing = [{"name": "keeper", "sources": ["Onue"], "house_pick": True}]
    existing += [{"name": f"x{i}", "sources": [f"s{i}"]} for i in range(14)]
    merged = runner.merge_second_pass(existing, [])
    assert merged[0]["name"] == "keeper"
    assert sum(1 for c in merged if c.get("house_pick")) == 1


def test_merge_second_pass_never_ships_two_house_picks():
    """The second pass is a separate ranking call and can crown its own.

    _one_per_venue does not care about the flag, so without an explicit check
    a merged ticket carried two reserved slots - observed on the 2026-08-23
    digest, which shipped with both the Millennium Falcon pies and the banh
    troi marked house_pick.
    """
    existing = [{"name": "falcon pies", "sources": ["Tiny Pies"], "house_pick": True}]
    new = [{"name": "banh troi", "sources": ["Austin Night Market"], "house_pick": True}]
    merged = runner.merge_second_pass(existing, new)
    assert sum(1 for c in merged if c.get("house_pick")) == 1
    assert merged[0]["name"] == "falcon pies"


def test_merge_second_pass_with_nothing_new_is_just_a_dedupe():
    existing = [{"name": "a", "sources": ["s1"]}, {"name": "b", "sources": ["s2"]}]
    assert [c["name"] for c in runner.merge_second_pass(existing, [])] == ["a", "b"]
