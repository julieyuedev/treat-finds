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


def test_the_day_of_month_does_not_matter_until_the_boundary():
    """It used to not matter at all. Since the lookahead it does, but only in
    the last week: any two days in the body of a month still agree."""
    assert seasonal.current_keywords(date(2026, 8, 1)) == seasonal.current_keywords(date(2026, 8, 20))
    assert seasonal.current_keywords(date(2026, 8, 1)) != seasonal.current_keywords(date(2026, 8, 31))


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


# ------------------------------------------------ month-boundary lookahead
def test_mid_month_returns_only_that_month():
    assert seasonal.current_keywords(date(2026, 8, 15)) == seasonal._CALENDAR[8]


def test_late_in_the_month_adds_the_next_one():
    """Keying purely on the current month undoes "lead the curve" at every
    boundary: on 30 August it offered late summer while the interesting drops
    were already pumpkin."""
    words = seasonal.current_keywords(date(2026, 8, 30))
    assert "late summer" in words
    assert "pumpkin" in words


def test_december_wraps_to_january():
    words = seasonal.current_keywords(date(2026, 12, 29))
    assert "peppermint" in words
    assert "lunar new year" in words


def test_no_duplicates_when_months_share_a_keyword():
    """November and December both carry cranberry."""
    words = seasonal.current_keywords(date(2026, 11, 28))
    assert len(words) == len(set(words))


def test_the_first_of_the_month_does_not_look_ahead():
    assert seasonal.current_keywords(date(2026, 9, 1)) == seasonal._CALENDAR[9]
