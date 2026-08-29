"""The runner takes its cooldown list from the app, and must survive not getting one.

The window used to live in the API while the exemption rule lived in the
runner, so the two could disagree without anything failing. The app owns both
now, but an older deploy will not send `benched`, and a run with no cooldown at
all would quietly send Julie back to venues she just filmed.
"""
from __future__ import annotations

import runner


def resolve(produced: list[dict], benched: list[str] | None) -> list[str]:
    """The runner's choice between the app's answer and the local fallback.

    Mirrors main() exactly. Extracted here because the real one sits inside a
    500-line function behind a live HTTP call.
    """
    if benched is None:
        return sorted({p["venue"] for p in produced if not p.get("cooldownExempt") and p.get("venue")})
    return sorted(set(benched))


PRODUCED = [
    {"venue": "Tiny Pies", "cooldownExempt": False},
    {"venue": "Trader Joe's", "cooldownExempt": True},
    {"venue": "Saltery ATX", "cooldownExempt": False},
]


def test_the_apps_list_wins_when_it_sends_one():
    assert resolve(PRODUCED, ["Tiny Pies", "Saltery ATX"]) == ["Saltery ATX", "Tiny Pies"]


def test_the_apps_list_wins_even_when_it_disagrees_with_the_local_view():
    """One authority. If the app says a venue is clear, it is clear."""
    assert resolve(PRODUCED, ["Tiny Pies"]) == ["Tiny Pies"]


def test_an_empty_list_from_the_app_means_nothing_is_benched():
    """Distinct from None. [] is an answer; None is the absence of one."""
    assert resolve(PRODUCED, []) == []


def test_a_missing_list_falls_back_rather_than_benching_nothing():
    """An older deploy must not silently disable the cooldown entirely."""
    assert resolve(PRODUCED, None) == ["Saltery ATX", "Tiny Pies"]


def test_the_fallback_still_honours_the_exemption():
    assert "Trader Joe's" not in resolve(PRODUCED, None)


def test_the_fallback_tolerates_a_row_with_no_venue():
    assert resolve([{"cooldownExempt": False}], None) == []


def test_duplicate_venues_collapse():
    assert resolve([], ["Tiny Pies", "Tiny Pies"]) == ["Tiny Pies"]


def test_get_produced_returns_a_pair():
    """Signature changed from a list to (produced, benched); callers unpack it."""
    import inspect

    sig = inspect.signature(runner.get_produced)
    assert "tuple" in str(sig.return_annotation)


def test_get_produced_raises_rather_than_returning_an_empty_cooldown(monkeypatch):
    """A failed lookup must not read as "nothing is on cooldown".

    Returning ([], None) meant the caller derived an empty cooldown from empty
    data and shipped a ticket with the rule silently not applied. The API is
    already required for the run to have sources at all, so a failure here is
    fatal rather than degraded.
    """
    import requests

    def boom(*_args, **_kwargs):
        raise requests.exceptions.Timeout("connection timed out")

    monkeypatch.setattr(runner.requests, "get", boom)
    try:
        runner.get_produced()
    except requests.exceptions.Timeout:
        return
    raise AssertionError("get_produced swallowed the failure instead of raising")
