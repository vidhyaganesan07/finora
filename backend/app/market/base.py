"""Market-data provider interface + normalised result types.

Every result carries its source and last-updated time so the UI and the LLM
can show where a number came from. Nothing here ever fabricates data: if the
provider is missing or fails, a MarketDataUnavailable error is raised.
"""
from abc import ABC, abstractmethod
from datetime import datetime, timezone


class MarketDataUnavailable(Exception):
    def __init__(self, reason: str, status_code: int = 503):
        super().__init__(reason)
        self.reason = reason
        self.status_code = status_code


def fetched_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class MarketProvider(ABC):
    name = "base"
    source_name = ""
    source_url = ""

    def source(self) -> dict:
        return {"name": self.source_name, "url": self.source_url}

    @abstractmethod
    async def quote(self, symbol: str) -> dict:
        """{kind:'quote', symbol, price, change, change_percent, open, high, low, previous_close,
            volume, currency?, last_updated, fetched_at, source}"""

    @abstractmethod
    async def history(self, symbol: str, days: int = 60) -> dict:
        """{kind:'history', symbol, points:[{date, close}], last_updated, fetched_at, source}"""

    @abstractmethod
    async def fx(self, from_currency: str, to_currency: str) -> dict:
        """{kind:'fx', from, to, rate, last_updated, fetched_at, source}"""


class NoMarketProvider(MarketProvider):
    """Used when MARKET_PROVIDER=none. Always reports that live data is unavailable."""

    name = "none"

    async def _fail(self):
        raise MarketDataUnavailable(
            "Live market data is not configured on this server. Set MARKET_PROVIDER and MARKET_API_KEY in backend/.env."
        )

    async def quote(self, symbol: str) -> dict:
        await self._fail()

    async def history(self, symbol: str, days: int = 60) -> dict:
        await self._fail()

    async def fx(self, from_currency: str, to_currency: str) -> dict:
        await self._fail()
