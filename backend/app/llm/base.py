"""Provider-agnostic LLM interface.

To add a provider (Anthropic, Azure, local model...), subclass LLMProvider,
implement `stream()`, and register it in llm/factory.py.
"""
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from dataclasses import dataclass


@dataclass
class ChatMessage:
    role: str  # "user" | "assistant"
    content: str


class LLMError(Exception):
    """Raised for any provider failure. `user_message` is safe to show in the UI."""

    def __init__(self, user_message: str, status_code: int = 502):
        super().__init__(user_message)
        self.user_message = user_message
        self.status_code = status_code


class LLMNotConfigured(LLMError):
    def __init__(self, detail: str = "No LLM API key is configured on the server."):
        super().__init__(
            f"{detail} Add LLM_PROVIDER and LLM_API_KEY to backend/.env and restart the server.",
            status_code=503,
        )


class LLMProvider(ABC):
    name: str = "base"
    model: str = ""

    @abstractmethod
    def stream(self, system_prompt: str, messages: list[ChatMessage]) -> AsyncIterator[str]:
        """Yield text chunks of the assistant's reply."""

    async def complete(self, system_prompt: str, messages: list[ChatMessage]) -> str:
        parts = [chunk async for chunk in self.stream(system_prompt, messages)]
        return "".join(parts)


def http_error_message(provider: str, status: int, body: str) -> LLMError:
    if status in (401, 403):
        return LLMError(f"{provider} rejected the API key (HTTP {status}). Check LLM_API_KEY in backend/.env.", 502)
    if status == 404:
        return LLMError(f"{provider} could not find the model (HTTP 404). Check LLM_MODEL in backend/.env.", 502)
    if status == 429:
        return LLMError(f"{provider} rate limit or quota reached (HTTP 429). Wait a moment and retry.", 429)
    snippet = body[:200].replace("\n", " ")
    return LLMError(f"{provider} returned HTTP {status}: {snippet}", 502)
