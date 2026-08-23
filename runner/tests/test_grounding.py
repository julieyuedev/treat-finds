"""The correctness floor: an item the source never mentioned must not ship.

A treat that isn't really at the store is the failure that erodes trust
fastest, and it is the one the extractor is most likely to invent.
"""
from __future__ import annotations

import grounding


def test_an_exact_name_in_the_source_text_is_grounded():
    assert grounding.is_grounded("Peach Cranberry Pie", "our new peach cranberry pie is here")


def test_matching_is_case_insensitive():
    assert grounding.is_grounded("PEACH PIE", "a peach pie appeared")


def test_an_invented_item_is_rejected():
    """The whole point: Haiku returning something the page never mentioned."""
    assert not grounding.is_grounded("Dubai Chocolate Croissant", "we sell bagels and coffee")


def test_a_partial_token_match_above_the_threshold_survives():
    """Deliberately lenient: catch invented items, do not police wording."""
    assert grounding.is_grounded("Honey Gochujang Corn Cookie", "honey gochujang corn cookies, now in")


def test_a_partial_token_match_below_the_threshold_is_dropped():
    assert not grounding.is_grounded("Strawberry Matcha Tiramisu Cake", "we have coffee and a strawberry scone")


def test_stopwords_do_not_count_as_evidence():
    """Otherwise "The New Fresh Special" grounds against almost any page."""
    assert not grounding.is_grounded("The New Fresh Special Ube Roll", "the new fresh special of the day")


def test_a_name_made_only_of_stopwords_is_kept():
    """Nothing meaningful to verify, so refusing it would be a false drop."""
    assert grounding.is_grounded("The New", "completely unrelated text")


def test_an_empty_name_is_never_grounded():
    assert not grounding.is_grounded("", "anything at all")
    assert not grounding.is_grounded("   ", "anything at all")


def test_the_threshold_is_adjustable():
    name, text = "Alpha Beta Gamma Delta", "alpha beta only"
    assert grounding.is_grounded(name, text, threshold=0.5)
    assert not grounding.is_grounded(name, text, threshold=0.9)


def test_filter_grounded_splits_kept_from_dropped():
    items = [
        {"name": "Peach Pie"},
        {"name": "Invented Ube Souffle Tower"},
        {"name": "Cranberry Scone"},
    ]
    kept, dropped = grounding.filter_grounded(items, "todays bakes: peach pie and a cranberry scone")
    assert [i["name"] for i in kept] == ["Peach Pie", "Cranberry Scone"]
    assert dropped == ["Invented Ube Souffle Tower"]


def test_filter_grounded_returns_dropped_names_for_the_audit_trail():
    """The runner logs these into the digest, so they have to come back out."""
    _, dropped = grounding.filter_grounded([{"name": "Nonexistent Croissant Thing"}], "bagels")
    assert dropped == ["Nonexistent Croissant Thing"]


def test_filter_grounded_on_empty_source_text_drops_everything_nameable():
    kept, dropped = grounding.filter_grounded([{"name": "Peach Pie"}], "")
    assert kept == [] and dropped == ["Peach Pie"]


def test_filter_grounded_handles_an_item_with_no_name_key():
    kept, dropped = grounding.filter_grounded([{}], "anything")
    assert kept == [] and dropped == [""]
