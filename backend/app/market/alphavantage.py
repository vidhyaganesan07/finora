"""Alpha Vantage market-data provider (free API key: https://www.alphavantage.co/support/#api-key).

Indian stocks use the BSE suffix, e.g. RELIANCE.BSE, TCS.BSE, INFY.BSE.
Note: the free tier has a small daily request quota and end-of-day / delayed data.
"""
import httpx

from .base import MarketDataUnavailable, MarketProvider, fetched_now

API_URL = "https://www.alphavantage.co/query"


def _f(value) -> float | None:
    try:
        return float(str(value).rstrip("%"))
    except (TypeError, ValueError):
        return None


class AlphaVantageProvider(MarketProvider):
    name = "alphavantage"
    source_name = "Alpha Vantage"
    source_url = "https://www.alphavantage.co"

    def __init__(self, api_key: str, timeout: float = 15.0):
        self.api_key = api_key
        self.timeout = timeout

    async def _get(self, params: dict) -> dict:
        params = {**params, "apikey": self.api_key}
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                resp = await client.get(API_URL, params=params)
        except httpx.HTTPError as exc:
            raise MarketDataUnavailable(f"Could not reach Alpha Vantage ({exc.__class__.__name__}).", 502) from exc
        if resp.status_code != 200:
            raise MarketDataUnavailable(f"Alpha Vantage returned HTTP {resp.status_code}.", 502)
        data = resp.json()
        if "Error Message" in data:
            raise MarketDataUnavailable("Alpha Vantage did not recognise that symbol. Indian stocks use e.g. RELIANCE.BSE.", 404)
        if "Note" in data or "Information" in data:
            raise MarketDataUnavailable("Alpha Vantage request limit reached or key invalid. Try again later.", 429)
        return data

    async def quote(self, symbol: str) -> dict:
        data = await self._get({"function": "GLOBAL_QUOTE", "symbol": symbol})
        q = data.get("Global Quote") or {}
        if not q.get("05. price"):
            raise MarketDataUnavailable(f"No quote data returned for {symbol}.", 404)
        return {
            "kind": "quote",
            "symbol": q.get("01. symbol", symbol),
            "price": _f(q.get("05. price")),
            "change": _f(q.get("09. change")),
            "change_percent": _f(q.get("10. change percent")),
            "open": _f(q.get("02. open")),
            "high": _f(q.get("03. high")),
            "low": _f(q.get("04. low")),
            "previous_close": _f(q.get("08. previous close")),
            "volume": _f(q.get("06. volume")),
            "currency": "INR" if symbol.upper().endswith((".BSE", ".NSE")) else None,
            "last_updated": q.get("07. latest trading day"),
            "fetched_at": fetched_now(),
            "note": "End-of-day or delayed data from the provider; not a real-time feed.",
            "source": self.source(),
        }

    async def history(self, symbol: str, days: int = 60) -> dict:
        data = await self._get({"function": "TIME_SERIES_DAILY", "symbol": symbol, "outputsize": "compact"})
        series = data.get("Time Series (Daily)") or {}
        if not series:
            raise MarketDataUnavailable(f"No price history returned for {symbol}.", 404)
        dates = sorted(series.keys())[-days:]
        points = [{"date": d, "close": _f(series[d].get("4. close"))} for d in dates]
        return {
            "kind": "history",
            "symbol": symbol,
            "points": points,
            "last_updated": (data.get("Meta Data") or {}).get("3. Last Refreshed", dates[-1]),
            "fetched_at": fetched_now(),
            "source": self.source(),
        }

    async def fx(self, from_currency: str, to_currency: str) -> dict:
        data = await self._get({"function": "CURRENCY_EXCHANGE_RATE",
                                "from_currency": from_currency, "to_currency": to_currency})
        r = data.get("Realtime Currency Exchange Rate") or {}
        if not r.get("5. Exchange Rate"):
            raise MarketDataUnavailable(f"No exchange rate returned for {from_currency}/{to_currency}.", 404)
        return {
            "kind": "fx",
            "from": from_currency,
            "to": to_currency,
            "rate": _f(r.get("5. Exchange Rate")),
            "last_updated": f"{r.get('6. Last Refreshed')} {r.get('7. Time Zone', '')}".strip(),
            "fetched_at": fetched_now(),
            "source": self.source(),
        }
