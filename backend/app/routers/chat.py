"""POST /api/chat — the main chat flow.

1. Validate input, find/create the conversation, apply the finance mode.
2. Redact credentials, store the user message (or prepare a regeneration).
3. Fetch live market data for explicit tickers (if a provider is configured).
4. Build the mode-specific system prompt + recent history and call the LLM.
5. Stream the answer to the browser as server-sent events and persist it.
   If the browser stops generation, the partial answer is saved as "stopped".
"""
import asyncio
import json
from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import SessionLocal, get_db
from ..llm import ChatMessage, LLMError, LLMProvider, get_llm
from ..market.base import MarketProvider
from ..market.service import gather_live_data, get_market_provider
from ..models import Conversation, Message, Preference, utcnow
from ..prompts import build_system_prompt, title_from_message
from ..safety import rate_limit, redact_sensitive
from ..schemas import ChatRequest

router = APIRouter(prefix="/api", tags=["chat"])


def get_prefs(db: Session) -> Preference:
    prefs = db.get(Preference, "local")
    if prefs is None:
        prefs = Preference(user_id="local")
        db.add(prefs)
        db.commit()
    return prefs


def build_history(messages: list[Message], limit: int) -> list[ChatMessage]:
    """Last `limit` messages, merging consecutive same-role turns (some providers require alternation)."""
    history: list[ChatMessage] = []
    for m in messages[-limit:]:
        if not m.content.strip():
            continue
        if history and history[-1].role == m.role:
            history[-1].content += "\n\n" + m.content
        else:
            history.append(ChatMessage(role=m.role, content=m.content))
    while history and history[0].role != "user":
        history.pop(0)
    return history


def sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, default=str)}\n\n"


def message_dict(m: Message) -> dict:
    return {"id": m.id, "role": m.role, "content": m.content, "meta": m.meta or {},
            "feedback": m.feedback, "created_at": m.created_at}


@router.post("/chat", dependencies=[Depends(rate_limit)])
async def chat(
    req: ChatRequest,
    db: Session = Depends(get_db),
    llm: LLMProvider = Depends(get_llm),
    market: MarketProvider = Depends(get_market_provider),
):
    settings = get_settings()
    if not req.regenerate:
        if not req.message:
            raise HTTPException(status_code=422, detail="Message cannot be empty.")
        if len(req.message) > settings.max_message_chars:
            raise HTTPException(status_code=422, detail=f"Message is too long (max {settings.max_message_chars} characters).")

    prefs = get_prefs(db)

    # --- conversation ------------------------------------------------------
    if req.conversation_id:
        conv = db.get(Conversation, req.conversation_id)
        if conv is None:
            raise HTTPException(status_code=404, detail="Conversation not found.")
    else:
        if req.regenerate:
            raise HTTPException(status_code=422, detail="conversation_id is required to regenerate.")
        conv = Conversation(mode=req.mode or prefs.default_mode)
        db.add(conv)
        db.flush()
    if req.mode:
        conv.mode = req.mode

    messages = list(db.scalars(select(Message).where(Message.conversation_id == conv.id).order_by(Message.id)))

    # --- user message / regeneration ---------------------------------------
    redactions: list[str] = []
    if req.regenerate:
        last_user_idx = max((i for i, m in enumerate(messages) if m.role == "user"), default=None)
        if last_user_idx is None:
            raise HTTPException(status_code=422, detail="Nothing to regenerate in this conversation.")
        for m in messages[last_user_idx + 1:]:
            db.delete(m)
        messages = messages[: last_user_idx + 1]
        user_msg = messages[-1]
    else:
        clean, redactions = redact_sensitive(req.message)
        user_msg = Message(conversation_id=conv.id, role="user", content=clean,
                           meta={"redacted": redactions} if redactions else {})
        db.add(user_msg)
        if not messages:
            conv.title = title_from_message(clean)
        messages.append(user_msg)
    db.commit()

    # --- grounding + prompt -------------------------------------------------
    live_block, live_cards = await gather_live_data(market, user_msg.content, settings.market_cache_seconds)
    system_prompt = build_system_prompt(conv.mode, prefs.country, prefs.currency, live_block)
    if redactions:
        system_prompt += (
            "\n\nNOTE: The user's latest message contained what looked like a password/OTP/PIN/card number. "
            "It was redacted before reaching you. Briefly warn them never to share such details with anyone, "
            "including FINORA, and to change them if they were real."
        )
    history = build_history(messages, settings.max_history_messages)

    meta = {
        "mode": conv.mode,
        "provider": llm.name,
        "model": llm.model,
        "live_data": live_cards,
    }
    conv_id, conv_title, user_dict = conv.id, conv.title, message_dict(user_msg)

    # --- non-streaming (used by tests / simple clients) ---------------------
    if not req.stream:
        try:
            text = await llm.complete(system_prompt, history)
        except LLMError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.user_message) from exc
        assistant = Message(conversation_id=conv_id, role="assistant", content=text, meta=meta)
        db.add(assistant)
        db.get(Conversation, conv_id).updated_at = utcnow()
        db.commit()
        return {"conversation": {"id": conv_id, "title": conv_title, "mode": meta["mode"]},
                "user_message": user_dict, "message": message_dict(assistant)}

    # --- streaming (SSE) ------------------------------------------------------
    async def event_stream() -> AsyncIterator[str]:
        parts: list[str] = []
        status = "complete"
        error_text = None
        yield sse("meta", {"conversation": {"id": conv_id, "title": conv_title, "mode": meta["mode"]},
                           "user_message": user_dict, "live_data": live_cards, "redacted": redactions})
        try:
            async for chunk in llm.stream(system_prompt, history):
                parts.append(chunk)
                yield sse("delta", {"text": chunk})
        except (asyncio.CancelledError, GeneratorExit):
            status = "stopped"
            raise
        except LLMError as exc:
            status, error_text = "error", exc.user_message
            yield sse("error", {"message": exc.user_message, "status": exc.status_code})
        except Exception:  # noqa: BLE001 — never leak internals to the client
            status, error_text = "error", "Unexpected server error while generating the answer."
            yield sse("error", {"message": error_text, "status": 500})
        finally:
            saved = None
            text = "".join(parts)
            if text.strip():
                with SessionLocal() as s:
                    m = Message(conversation_id=conv_id, role="assistant", content=text,
                                meta={**meta, "status": status, **({"error": error_text} if error_text else {})})
                    s.add(m)
                    c = s.get(Conversation, conv_id)
                    if c is not None:
                        c.updated_at = utcnow()
                    s.commit()
                    saved = message_dict(m)
            if status != "stopped":
                yield sse("done", {"message": saved, "status": status})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
