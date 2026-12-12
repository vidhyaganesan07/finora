"""Market service: provider selection, input validation, caching and
detection of explicit tickers in chat messages (for source-grounded answers)."""
import re
import time

from ..config import Settings, get_settings
from .alphavantage import AlphaVantageProvider
from .base import MarketDataUnavailable, MarketProvider, NoMarketProvider

SYMBOL_RE = re.compile(r"^[A-Za-z0-9&\-]{1,20}(\.[A-Za-z]{1,4})?$")
CURRENCY_RE = re.compile(r"^[A-Za-z]{3}$")

# Tickers written explicitly in a chat message, e.g. "RELIANCE.BSE", "TCS.BSE", "$AAPL".
CHAT_TICKER_RE = re.compile(r"(?<![\w$])(?:\$([A-Z]{1,6})|([A-Z][A-Z0-9&\-]{0,19}\.(?:BSE|NSE)))(?!\w)")
CHAT_FX_RE = re.compile(r"\b([A-Z]{3})\s*/\s*([A-Z]{3})\b")
KNOWN_CURRENCIES = {"INR", "USD", "EUR", "GBP", "JPY", "AUD", "CAD", "SGD", "AED", "CHF", "CNY"}


def build_market_provider(settings: Settings) -> MarketProvider:
    name = settings.market_provider.lower().strip()
    if name == "alphavantage" and settings.market_api_key:
        return AlphaVantageProvider(settings.market_api_key)
    return NoMarketProvider()


def get_market_provider() -> MarketProvider:
    """FastAPI dependency (overridden in tests)."""
    return build_market_provider(get_settings())


def validate_symbol(symbol: str) -> str:
    symbol = (symbol or "").strip().upper()
    if not SYMBOL_RE.match(symbol):
        raise MarketDataUnavailable("Invalid symbol format. Example: RELIANCE.BSE or AAPL.", 422)
    return symbol


def validate_currency(code: str) -> str:
    code = (code or "").strip().upper()
    if not CURRENCY_RE.match(code):
        raise MarketDataUnavailable("Currency codes must be 3 letters, e.g. USD, INR.", 422)
    return code


_cache: dict[tuple, tuple[float, dict]] = {}


async def cached(provider: MarketProvider, key: tuple, ttl: int, fn):
    now = time.monotonic()
    full_key = (provider.name, *key)
    hit = _cache.get(full_key)
    if hit and now - hit[0] < ttl:
        return hit[1]
    result = await fn()
    _cache[full_key] = (now, result)
    return result


def extract_market_requests(message: str, limit: int = 3) -> list[tuple]:
    """Find explicit tickers / currency pairs the user wrote. Returns [('quote', SYM) | ('fx', A, B)]."""
    found: list[tuple] = []
    for m in CHAT_TICKER_RE.finditer(message):
        sym = m.group(1) or m.group(2)
        if ("quote", sym) not in found:
            found.append(("quote", sym))
    for m in CHAT_FX_RE.finditer(message):
        a, b = m.group(1), m.group(2)
        if a in KNOWN_CURRENCIES and b in KNOWN_CURRENCIES and ("fx", a, b) not in found:
            found.append(("fx", a, b))
    return found[:limit]


async def gather_live_data(provider: MarketProvider, message: str, ttl: int) -> tuple[str | None, list[dict]]:
    """Fetch data for tickers in the message. Returns (prompt block, cards for the UI).

    Failures are reported honestly in both the prompt block and the cards.
    """
    requests = extract_market_requests(message)
    if not requests:
        return None, []
    cards: list[dict] = []
    for req in requests:
        try:
            if req[0] == "quote":
                cards.append(await cached(provider, req, ttl, lambda r=req: provider.quote(r[1])))
            else:
                cards.append(await cached(provider, req, ttl, lambda r=req: provider.fx(r[1], r[2])))
        except MarketDataUnavailable as exc:
            label = req[1] if req[0] == "quote" else f"{req[1]}/{req[2]}"
            cards.append({"kind": "unavailable", "symbol": label, "reason": exc.reason})

    lines = ["LIVE DATA (fetched by the FINORA server for this message — the ONLY current figures you may state):"]
    for c in cards:
        if c["kind"] == "quote":
            lines.append(
                f"- {c['symbol']}: price {c['price']}, change {c['change']} ({c['change_percent']}%), "
                f"open {c['open']}, high {c['high']}, low {c['low']}, previous close {c['previous_close']}. "
                f"Last trading day {c['last_updated']}. Source: {c['source']['name']} ({c['source']['url']}). {c.get('note', '')}"
            )
        elif c["kind"] == "fx":
            lines.append(
                f"- {c['from']}/{c['to']} exchange rate {c['rate']}, last refreshed {c['last_updated']}. "
                f"Source: {c['source']['name']} ({c['source']['url']})."
            )
        else:
            lines.append(f"- {c['symbol']}: LIVE DATA UNAVAILABLE ({c['reason']}). Tell the user you could not retrieve it; do not guess.")
    return "\n".join(lines), cards
