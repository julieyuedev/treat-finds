"""The seasonal calendar and the content hash that decides what gets re-read."""
from __future__ import annotations

from datetime import date

import runner
import seasonal


# ------------------------------------------------------------------ calendar
def test_every_month_has_keywords():
    """A missing month returns [] and quietly drops the seasonal signal."""
    for month in range(1, 13):
        assert seasonal.current_keywords(date(2026, month, 15)), f"month {month} is empty"


def test_keywords_lead_the_curve_rather_than_chasing_it():
    """August points at late summer, not at what already peaked in June."""
    assert "peach" in seasonal.current_keywords(date(2026, 8, 23))
    assert "pumpkin" in seasonal.current_keywords(date(2026, 9, 1))


def test_the_day_of_month_does_not_matter():
    first = seasonal.current_keywords(date(2026, 8, 1))
    last = seasonal.current_keywords(date(2026, 8, 31))
    assert first == last


def test_current_keywords_defaults_to_today():
    assert seasonal.current_keywords() == seasonal.current_keywords(date.today())


# ---------------------------------------------------------------- content hash
def test_identical_content_hashes_identically():
    """This is what lets an unchanged source skip a paid extraction."""
    assert runner.content_hash("a post about pie") == runner.content_hash("a post about pie")


def test_changed_content_hashes_differently():
    """A new post has to invalidate the cache or the run goes stale."""
    assert runner.content_hash("one post") != runner.content_hash("one post, and another")


def test_a_single_character_change_is_enough():
    assert runner.content_hash("peach pie") != runner.content_hash("peach pié")


def test_empty_content_hashes_without_raising():
    assert isinstance(runner.content_hash(""), str)
    assert runner.content_hash("") != runner.content_hash("x")
