"""Conversation CRUD: list/search, create, get, rename/update, delete, clear, feedback."""
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..models import Conversation, Message
from ..schemas import (
    ConversationCreate,
    ConversationDetail,
    ConversationOut,
    ConversationUpdate,
    FeedbackIn,
    MessageOut,
)

router = APIRouter(prefix="/api", tags=["conversations"])


def get_conversation_or_404(db: Session, conversation_id: str) -> Conversation:
    conv = db.get(Conversation, conversation_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return conv


@router.get("/conversations", response_model=list[ConversationOut])
def list_conversations(
    q: str | None = Query(default=None, max_length=100, description="Search titles and message text"),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    stmt = select(Conversation).order_by(Conversation.updated_at.desc()).limit(limit)
    if q and q.strip():
        like = f"%{q.strip()}%"
        matching = select(Message.conversation_id).where(Message.content.ilike(like))
        stmt = stmt.where(or_(Conversation.title.ilike(like), Conversation.id.in_(matching)))
    return db.scalars(stmt).all()


@router.post("/conversations", response_model=ConversationOut, status_code=201)
def create_conversation(body: ConversationCreate, db: Session = Depends(get_db)):
    conv = Conversation(title=(body.title or "New conversation").strip() or "New conversation", mode=body.mode)
    db.add(conv)
    db.commit()
    return conv


@router.get("/conversations/{conversation_id}", response_model=ConversationDetail)
def get_conversation(conversation_id: str, db: Session = Depends(get_db)):
    stmt = (
        select(Conversation)
        .options(selectinload(Conversation.messages))
        .where(Conversation.id == conversation_id)
    )
    conv = db.scalars(stmt).first()
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return conv


@router.patch("/conversations/{conversation_id}", response_model=ConversationOut)
def update_conversation(conversation_id: str, body: ConversationUpdate, db: Session = Depends(get_db)):
    conv = get_conversation_or_404(db, conversation_id)
    if body.title is None and body.mode is None:
        raise HTTPException(status_code=422, detail="Provide a title and/or mode to update.")
    if body.title is not None:
        conv.title = body.title
    if body.mode is not None:
        conv.mode = body.mode
    db.commit()
    return conv


@router.delete("/conversations/{conversation_id}", status_code=204)
def delete_conversation(conversation_id: str, db: Session = Depends(get_db)):
    conv = get_conversation_or_404(db, conversation_id)
    db.delete(conv)
    db.commit()
    return Response(status_code=204)


@router.delete("/conversations/{conversation_id}/messages", status_code=204)
def clear_conversation(conversation_id: str, db: Session = Depends(get_db)):
    get_conversation_or_404(db, conversation_id)
    db.execute(delete(Message).where(Message.conversation_id == conversation_id))
    db.commit()
    return Response(status_code=204)


@router.post("/messages/{message_id}/feedback", response_model=MessageOut)
def set_feedback(message_id: int, body: FeedbackIn, db: Session = Depends(get_db)):
    msg = db.get(Message, message_id)
    if msg is None or msg.role != "assistant":
        raise HTTPException(status_code=404, detail="Assistant message not found.")
    msg.feedback = body.feedback
    db.commit()
    return msg
