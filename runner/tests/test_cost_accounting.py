"""Run cost is the number decisions get made on, so it has to be right.

Extraction runs on a thread pool, which is the interesting part: += on a dict
value is a read then a write, and a lost update here does not raise, it just
quietly bills a run less than it cost.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

import pytest

import analyst


class FakeUsage:
    """Shaped like the SDK's usage object, including the cache fields."""

    def __init__(self, input_tokens=0, output_tokens=0, cache_creation_input_tokens=0, cache_read_input_tokens=0):
        self.input_tokens = input_tokens
        self.output_tokens = output_tokens
        self.cache_creation_input_tokens = cache_creation_input_tokens
        self.cache_read_input_tokens = cache_read_input_tokens


@pytest.fixture(autouse=True)
def reset_usage():
    """The counters are module state, so each test starts from zero."""
    before = dict(analyst._usage)
    for k in analyst._usage:
        analyst._usage[k] = 0 if isinstance(analyst._usage[k], int) else 0.0
    yield
    analyst._usage.update(before)


def test_plain_input_tokens_are_billed_at_face_value():
    analyst._track(analyst.HAIKU, FakeUsage(input_tokens=1000, output_tokens=200))
    assert analyst._usage["haiku_in"] == 1000
    assert analyst._usage["haiku_out"] == 200
    assert analyst._usage["calls"] == 1


def test_a_cache_write_costs_more_than_a_plain_token():
    """Anthropic charges 1.25x to create a cache entry."""
    analyst._track(analyst.HAIKU, FakeUsage(cache_creation_input_tokens=1000))
    assert analyst._usage["haiku_in"] == pytest.approx(1250)


def test_a_cache_read_costs_a_tenth():
    analyst._track(analyst.HAIKU, FakeUsage(cache_read_input_tokens=1000))
    assert analyst._usage["haiku_in"] == pytest.approx(100)


def test_the_three_input_kinds_add_up():
    analyst._track(
        analyst.HAIKU,
        FakeUsage(input_tokens=100, cache_creation_input_tokens=100, cache_read_input_tokens=100),
    )
    assert analyst._usage["haiku_in"] == pytest.approx(100 + 125 + 10)


def test_haiku_and_the_judge_are_counted_separately():
    analyst._track(analyst.HAIKU, FakeUsage(input_tokens=10, output_tokens=1))
    analyst._track(analyst.JUDGE, FakeUsage(input_tokens=20, output_tokens=2))
    assert analyst._usage["haiku_in"] == 10
    assert analyst._usage["judge_in"] == 20
    assert analyst._usage["calls"] == 2


def test_missing_cache_fields_do_not_break_accounting():
    """Older SDK responses simply do not carry them."""

    class Bare:
        input_tokens = 50
        output_tokens = 5

    analyst._track(analyst.HAIKU, Bare())
    assert analyst._usage["haiku_in"] == 50


def test_run_cost_prices_each_model_from_its_own_rate_card():
    analyst._usage["haiku_in"] = 1_000_000
    analyst._usage["haiku_out"] = 1_000_000
    analyst._usage["judge_in"] = 1_000_000
    analyst._usage["judge_out"] = 1_000_000
    hi, ho = analyst.PRICES[analyst.HAIKU]
    ji, jo = analyst.PRICES[analyst.JUDGE]
    assert analyst.run_cost()["usd"] == pytest.approx(hi + ho + ji + jo)


def test_a_zero_call_run_costs_nothing():
    assert analyst.run_cost()["usd"] == pytest.approx(0.0)


def test_concurrent_tracking_does_not_lose_updates():
    """Extraction runs eight at a time; += on a dict value is not atomic.

    Without the lock this under-reports, and it does it silently, which is the
    worst way for a cost number to be wrong.
    """
    calls = 500
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(lambda _: analyst._track(analyst.HAIKU, FakeUsage(input_tokens=1, output_tokens=1)), range(calls)))
    assert analyst._usage["calls"] == calls
    assert analyst._usage["haiku_in"] == calls
    assert analyst._usage["haiku_out"] == calls
