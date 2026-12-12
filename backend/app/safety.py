"""Safety helpers: credential redaction and rate limiting.

Users sometimes paste OTPs, PINs, passwords or card numbers into chats.
FINORA redacts them *before* they are stored or sent to the LLM provider.
"""
import re
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

REDACTED = "[REDACTED]"

_SECRET_WORDS = r"(?:password|passwd|passcode|pass\s*word|m?pin|upi\s*pin|atm\s*pin|cvv|cvc|otp|one[\s-]*time[\s-]*password|login\s*id|user\s*id|net\s*banking\s*id)"
SECRET_RE = re.compile(
    rf"(\b{_SECRET_WORDS}\b\s*(?:is|was|=|:|-)?\s*)(?:\"[^\"]+\"|'[^']+'|[^\s,.;]+)",
    re.IGNORECASE,
)
CARD_RE = re.compile(r"\b(?:\d[ -]?){12,18}\d\b")


def _luhn_ok(digits: str) -> bool:
    total, alt = 0, False
    for ch in reversed(digits):
        d = int(ch)
        if alt:
            d *= 2
            if d > 9:
                d -= 9
        total += d
        alt = not alt
    return total % 10 == 0


def redact_sensitive(text: str) -> tuple[str, list[str]]:
    """Return (redacted_text, kinds_found)."""
    found: list[str] = []

    def _secret(m: re.Match) -> str:
        found.append("credential")
        return m.group(1) + REDACTED

    text = SECRET_RE.sub(_secret, text)

    def _card(m: re.Match) -> str:
        digits = re.sub(r"\D", "", m.group(0))
        if 13 <= len(digits) <= 19 and _luhn_ok(digits):
            found.append("card_number")
            return REDACTED
        return m.group(0)

    text = CARD_RE.sub(_card, text)
    return text, sorted(set(found))


class RateLimiter:
    """Simple in-memory sliding-window limiter (per client IP).

    Fine for a single-process dev server. Use Redis for multi-instance deployments.
    """

    def __init__(self, limit_per_minute: int):
        self.limit = limit_per_minute
        self.hits: dict[str, deque] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        q = self.hits[key]
        while q and now - q[0] > 60:
            q.popleft()
        if len(q) >= self.limit:
            retry = int(60 - (now - q[0])) + 1
            raise HTTPException(
                status_code=429,
                detail=f"Too many requests. Please wait {retry}s and try again.",
                headers={"Retry-After": str(retry)},
            )
        q.append(now)

    def reset(self) -> None:
        self.hits.clear()


_limiter: RateLimiter | None = None


def get_limiter() -> RateLimiter:
    global _limiter
    if _limiter is None:
        from .config import get_settings

        _limiter = RateLimiter(get_settings().rate_limit_per_minute)
    return _limiter


def rate_limit(request: Request) -> None:
    """FastAPI dependency."""
    client = request.client.host if request.client else "unknown"
    get_limiter().check(client)
