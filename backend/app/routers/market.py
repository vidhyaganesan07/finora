"""GET /api/market — quotes, price history and FX rates from the configured provider."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query

from ..config import get_settings
from ..market.base import MarketDataUnavailable, MarketProvider
from ..market.service import cached, get_market_provider, validate_currency, validate_symbol
from ..safety import rate_limit

router = APIRouter(prefix="/api", tags=["market"])


@router.get("/market", dependencies=[Depends(rate_limit)])
async def market(
    type: Literal["quote", "history", "fx"] = Query(default="quote"),
    symbol: str | None = Query(default=None, max_length=24),
    days: int = Query(default=60, ge=5, le=100),
    from_currency: str | None = Query(default=None, alias="from", max_length=3),
    to_currency: str | None = Query(default=None, alias="to", max_length=3),
    provider: MarketProvider = Depends(get_market_provider),
):
    ttl = get_settings().market_cache_seconds
    try:
        if type == "fx":
            a = validate_currency(from_currency or "USD")
            b = validate_currency(to_currency or "INR")
            return await cached(provider, ("fx", a, b), ttl, lambda: provider.fx(a, b))
        if not symbol:
            raise MarketDataUnavailable("A symbol is required, e.g. RELIANCE.BSE.", 422)
        sym = validate_symbol(symbol)
        if type == "history":
            return await cached(provider, ("history", sym, days), ttl, lambda: provider.history(sym, days))
        return await cached(provider, ("quote", sym), ttl, lambda: provider.quote(sym))
    except MarketDataUnavailable as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.reason) from exc
