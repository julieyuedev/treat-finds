"""runner.py reads its config at import time, so the env has to exist first.

These are deliberately non-functional values: every test in this suite is
pure, and anything that reached out over the network with them would fail
loudly rather than quietly hitting something real.
"""
from __future__ import annotations

import os

os.environ.setdefault("APP_URL", "http://runner.test.invalid")
os.environ.setdefault("RUNNER_SECRET", "test-secret")
os.environ.setdefault("ANTHROPIC_API_KEY", "test-key-not-a-real-one")
