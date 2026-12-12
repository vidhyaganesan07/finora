"""Pydantic request/response schemas with input validation."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Mode = Literal["personal_finance", "saving", "investing", "trading", "market_research", "education"]
CURRENCY_PATTERN = r"^[A-Z]{3}$"


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    role: str
    content: str
    meta: dict = {}
    feedback: str | None = None
    created_at: datetime


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    mode: str
    created_at: datetime
    updated_at: datetime


class ConversationDetail(ConversationOut):
    messages: list[MessageOut] = []


class ConversationCreate(BaseModel):
    title: str | None = Field(default=None, max_length=120)
    mode: Mode = "education"


class ConversationUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    mode: Mode | None = None

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = v.strip()
        if not v:
            raise ValueError("title cannot be blank")
        return v


class ChatRequest(BaseModel):
    conversation_id: str | None = Field(default=None, max_length=32)
    message: str | None = Field(default=None, max_length=8000)
    mode: Mode | None = None
    regenerate: bool = False  # re-answer the last user message
    stream: bool = True

    @field_validator("message")
    @classmethod
    def strip_message(cls, v: str | None) -> str | None:
        return v.strip() if v is not None else v


class FeedbackIn(BaseModel):
    feedback: Literal["up", "down"] | None


class PreferencesIn(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=60)
    country: str | None = Field(default=None, min_length=2, max_length=60)
    currency: str | None = Field(default=None, pattern=CURRENCY_PATTERN)
    default_mode: Mode | None = None


class PreferencesOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    display_name: str
    country: str
    currency: str
    default_mode: str
