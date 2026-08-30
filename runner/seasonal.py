"""Free, offline seasonal signal.

A leading-demand calendar so the analyst can tag items as seasonal without a
paid trend API. Keyed by month; each entry lists the flavors/themes that are
*about to* trend (we lead the curve, not chase it). Extend as Julie learns the
ATX seasonal rhythm. A richer Pinterest/Google-Trends adapter can replace this
later without changing the analyst contract.
"""
from __future__ import annotations

from datetime import date

# month (1-12) -> list of seasonal keywords trending into / during that month
_CALENDAR: dict[int, list[str]] = {
    1: ["citrus", "yuzu", "blood orange", "matcha", "red bean", "lunar new year"],
    2: ["strawberry", "chocolate", "valentine", "raspberry", "lunar new year"],
    3: ["sakura", "cherry blossom", "matcha", "ube", "lemon", "spring"],
    4: ["sakura", "strawberry", "lemon", "lavender", "easter", "spring"],
    5: ["strawberry", "mango", "lavender", "matcha", "tres leches", "stone fruit"],
    6: ["mango", "peach", "passion fruit", "coconut", "lychee", "summer berry"],
    7: ["peach", "watermelon", "ube", "coconut", "key lime", "tropical"],
    8: ["peach", "stone fruit", "corn", "honey", "late summer"],
    9: ["pumpkin", "apple", "chai", "maple", "fig", "early fall"],
    10: ["pumpkin", "apple", "cinnamon", "maple", "caramel", "halloween"],
    11: ["pumpkin", "pecan", "sweet potato", "cranberry", "chai", "thanksgiving"],
    12: ["peppermint", "gingerbread", "eggnog", "chestnut", "cranberry", "holiday"],
}


# Inside this many days of the month ending, next month's themes are already
# the ones about to trend, so both lists apply.
_LOOKAHEAD_DAYS = 8


def _days_left_in_month(d: date) -> int:
    nxt = date(d.year + (d.month == 12), (d.month % 12) + 1, 1)
    return (nxt - d).days


def current_keywords(today: date | None = None) -> list[str]:
    """This month's themes, plus next month's once the turn is close.

    The calendar leads demand rather than chasing it, but keying purely on the
    current month undoes that at every boundary: on 30 August it returned late
    summer and nothing else, while the interesting drops were already pumpkin.
    """
    today = today or date.today()
    words = list(_CALENDAR.get(today.month, []))
    if _days_left_in_month(today) <= _LOOKAHEAD_DAYS:
        nxt = (today.month % 12) + 1
        for w in _CALENDAR.get(nxt, []):
            if w not in words:
                words.append(w)
    return words
