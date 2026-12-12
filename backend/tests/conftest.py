"""Test setup: isolated SQLite DB + test doubles for the LLM and market providers.

The fake providers exist ONLY in tests so we can check the chat pipeline
(persistence, prompts, modes, streaming, safety) without calling a paid API.
The real app never falls back to them.
"""
import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["LLM_API_KEY"] = ""
os.environ["MARKET_PROVIDER"] = "none"
os.environ["RATE_LIMIT_PER_MINUTE"] = "1000"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, engine  # noqa: E402
from app.llm import LLMProvider, get_llm  # noqa: E402
from app.main import app  # noqa: E402
from app.market.base import MarketProvider, fetched_now  # noqa: E402
from app.market.service import _cache, get_market_provider  # noqa: E402
from app.safety import get_limiter  # noqa: E402


class FakeLLM(LLMProvider):
    name = "fake"
    model = "fake-model"

    def __init__(self):
        self.calls: list[dict] = []
        self.reply = "## Direct answer\nSaving means setting money aside.\n\n> **Key insight:** start small."

    async def stream(self, system_prompt, messages):
        self.calls.append({"system": system_prompt, "messages": messages})
        for word in self.reply.split(" "):
            yield word + " "


class FakeMarket(MarketProvider):
    name = "fake"
    source_name = "Test Feed"
    source_url = "https://example.test"

    async def quote(self, symbol):
        return {"kind": "quote", "symbol": symbol, "price": 2500.5, "change": 10.0, "change_percent": 0.4,
                "open": 2490.0, "high": 2510.0, "low": 2480.0, "previous_close": 2490.5, "volume": 1000,
                "last_updated": "2026-12-10", "fetched_at": fetched_now(), "source": self.source()}

    async def history(self, symbol, days=60):
        return {"kind": "history", "symbol": symbol,
                "points": [{"date": f"2026-12-0{i}", "close": 100 + i} for i in range(1, 6)],
                "last_updated": "2026-12-05", "fetched_at": fetched_now(), "source": self.source()}

    async def fx(self, a, b):
        return {"kind": "fx", "from": a, "to": b, "rate": 85.1, "last_updated": "2026-12-10 UTC",
                "fetched_at": fetched_now(), "source": self.source()}


@pytest.fixture()
def fake_llm():
    return FakeLLM()


@pytest.fixture()
def client(fake_llm):
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    _cache.clear()
    get_limiter().reset()
    app.dependency_overrides[get_llm] = lambda: fake_llm
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture()
def market_client(client):
    app.dependency_overrides[get_market_provider] = lambda: FakeMarket()
    yield client
