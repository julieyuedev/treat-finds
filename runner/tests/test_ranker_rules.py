"""The deterministic layer that cleans up after the ranker.

Every rule in here exists because the model broke a rule the prompt asked for.
The prompt is the request; this module is the enforcement, so these tests are
the only thing standing between a bad ticket and production.
"""
from __future__ import annotations

import json

import analyst


# --------------------------------------------------------------- one per venue
def test_one_per_venue_keeps_the_highest_ranked_of_a_duplicate_venue():
    cands = [
        {"name": "Strawberry Puff", "sources": ["Beard Papa's"]},
        {"name": "Matcha Puff", "sources": ["Beard Papa's"]},
        {"name": "Cheetos", "sources": ["Markie Devo"]},
    ]
    kept = [c["name"] for c in analyst._one_per_venue(cands)]
    assert kept == ["Strawberry Puff", "Cheetos"]


def test_one_per_venue_preserves_ranking_order():
    """Membership is decided by the dedupe; order stays the ranker's."""
    plain = [
        {"name": "A", "sources": ["s1"]},
        {"name": "B", "sources": ["s2"], "house_pick": True},
        {"name": "C", "sources": ["s3"]},
    ]
    assert [c["name"] for c in analyst._one_per_venue(plain)] == ["A", "B", "C"]


def test_one_per_venue_lets_the_house_pick_win_its_venue_from_below():
    """The reserved slot cannot be deduped away by whatever outranked it.

    Without this the house pick could be silently removed by a higher-ranked
    item that happened to share its venue, which defeats the point of
    reserving a slot at all.
    """
    cands = [
        {"name": "Ordinary Croissant", "sources": ["Onue Bakery"]},
        {"name": "One-Morning Taiyaki", "sources": ["Onue Bakery"], "house_pick": True},
    ]
    kept = [c["name"] for c in analyst._one_per_venue(cands)]
    assert kept == ["One-Morning Taiyaki"]


def test_one_per_venue_treats_the_ig_suffix_as_the_same_venue():
    """"Beard Papa's" and "Beard Papa's (IG)" are one store, not two."""
    cands = [
        {"name": "Spicy Cheezy Puff", "sources": ["Beard Papa's (IG)"]},
        {"name": "Original Puff", "sources": ["Beard Papa's"]},
    ]
    assert len(analyst._one_per_venue(cands)) == 1


def test_one_per_venue_falls_back_to_the_name_when_a_candidate_has_no_source():
    cands = [{"name": "Mystery Item"}, {"name": "Mystery Item"}, {"name": "Other"}]
    assert len(analyst._one_per_venue(cands)) == 2


def test_one_per_venue_handles_an_empty_ticket():
    assert analyst._one_per_venue([]) == []


# ------------------------------------------------------------ one house pick
def test_only_one_house_pick_strips_all_but_the_highest_ranked():
    """Two reserved slots is a loophole, not a reservation.

    Each house pick exempts an item from the travel test and from traction.
    Two of them exempts two, which is the difference between a reserved slot
    and simply switching the rules off.
    """
    multi = [
        {"name": "first", "house_pick": True},
        {"name": "second", "house_pick": True},
        {"name": "third", "house_pick": True},
    ]
    analyst._only_one_house_pick(multi)
    assert [bool(c.get("house_pick")) for c in multi] == [True, False, False]


def test_only_one_house_pick_allows_a_ticket_with_none():
    """No qualifying find is a legitimate answer; the slot is not mandatory."""
    none = [{"name": "x"}, {"name": "y"}]
    analyst._only_one_house_pick(none)
    assert not any(c.get("house_pick") for c in none)


def test_only_one_house_pick_leaves_a_correct_ticket_alone():
    one = [{"name": "a"}, {"name": "b", "house_pick": True}, {"name": "c"}]
    analyst._only_one_house_pick(one)
    assert [bool(c.get("house_pick")) for c in one] == [False, True, False]


# ------------------------------------------------------------------- fill lanes
def test_fill_lanes_recovers_a_missing_lane_from_the_venue():
    cands = [{"name": "Taiyaki", "sources": ["Austin Night Market"]}]
    aggregated = [{"name": "Taiyaki", "source": "Austin Night Market", "lane": "wildcard"}]
    analyst._fill_lanes(cands, aggregated)
    assert cands[0]["lane"] == "wildcard"


def test_fill_lanes_defaults_an_unknown_venue_to_nearby_never_aisle():
    """Calling an unknown Austin venue "aisle" would promise a grocery run.

    A citywide feed carries no lane of its own. Nearby is the honest default:
    an unknown venue is still a trip.
    """
    cands = [{"name": "Cake Ekmek", "sources": ["Austin Foodstagram"]}]
    analyst._fill_lanes(cands, [])
    assert cands[0]["lane"] == "nearby"


def test_fill_lanes_does_not_overwrite_a_lane_the_ranker_set():
    cands = [{"name": "X", "sources": ["Some Feed"], "lane": "downtown"}]
    aggregated = [{"name": "X", "source": "Some Feed", "lane": "aisle"}]
    analyst._fill_lanes(cands, aggregated)
    assert cands[0]["lane"] == "downtown"


# ------------------------------------------------------------------ fill media
def test_fill_media_reattaches_a_permalink_the_ranker_dropped():
    """A run went 7-of-7 permalinks to 0-of-6 as the prompt grew.

    The field was never missing from the data, only dropped in transit by a
    model asked to copy it through verbatim. It is recovered here instead.
    """
    cands = [{"name": "Taiyaki"}]
    aggregated = [{"name": "taiyaki", "permalink": "https://example/p/1", "image_url": "https://cdn/x.jpg"}]
    analyst._fill_media(cands, aggregated)
    assert cands[0]["permalink"] == "https://example/p/1"
    assert cands[0]["image_url"] == "https://cdn/x.jpg"


def test_fill_media_does_not_clobber_what_the_ranker_did_return():
    cands = [{"name": "Taiyaki", "permalink": "https://kept/by/ranker"}]
    aggregated = [{"name": "Taiyaki", "permalink": "https://from/pool"}]
    analyst._fill_media(cands, aggregated)
    assert cands[0]["permalink"] == "https://kept/by/ranker"


def test_fill_media_is_a_noop_for_a_candidate_with_no_observed_match():
    cands = [{"name": "Renamed By The Ranker"}]
    analyst._fill_media(cands, [{"name": "Original Name", "permalink": "https://x"}])
    assert cands[0].get("permalink") in (None, "")


# --------------------------------------------------------------- judge payload
def test_for_ranker_strips_the_fields_the_judge_never_reads():
    """Media URLs measured 60% of everything sent to the judge.

    They are signed CDN links of several hundred characters, the ranker never
    uses them, and _fill_media re-attaches them from the pool afterwards.
    """
    payload = analyst._for_ranker(
        [{"name": "X", "source": "S", "image_url": "https://cdn/very/long", "permalink": "https://ig/p/1"}]
    )
    assert "cdn" not in payload
    assert "ig/p" not in payload
    assert "X" in payload and "S" in payload


def test_for_ranker_emits_compact_json():
    """indent=1 spent a newline and a space per field across ~1,000 items."""
    payload = analyst._for_ranker([{"a": 1, "b": 2}])
    assert "\n" not in payload
    assert ", " not in payload
    assert json.loads(payload) == [{"a": 1, "b": 2}]


def test_for_ranker_does_not_mutate_the_aggregated_pool():
    """_fill_media runs after the call and still needs those URLs."""
    aggregated = [{"name": "X", "permalink": "https://ig/p/1", "image_url": "https://cdn/x"}]
    analyst._for_ranker(aggregated)
    assert aggregated[0]["permalink"] == "https://ig/p/1"
    assert aggregated[0]["image_url"] == "https://cdn/x"


def test_for_ranker_handles_an_empty_pool():
    assert analyst._for_ranker([]) == "[]"
