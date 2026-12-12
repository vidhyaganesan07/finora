"""Google Gemini provider (REST, streaming via server-sent events). Has a free tier."""
import json
from collections.abc import AsyncIterator

import httpx

from .base import ChatMessage, LLMError, LLMProvider, http_error_message

API_ROOT = "https://generativelanguage.googleapis.com/v1beta/models"


class GeminiProvider(LLMProvider):
    name = "gemini"

    def __init__(self, api_key: str, model: str = "", temperature: float = 0.4,
                 max_tokens: int = 2048, timeout: float = 60.0):
        self.api_key = api_key
        self.model = model or "gemini-2.5-flash"
        self.temperature = temperature
        self.max_tokens = max_tokens
        self.timeout = timeout

    async def stream(self, system_prompt: str, messages: list[ChatMessage]) -> AsyncIterator[str]:
        body = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [
                {"role": "model" if m.role == "assistant" else "user", "parts": [{"text": m.content}]}
                for m in messages
            ],
            "generationConfig": {"temperature": self.temperature, "maxOutputTokens": self.max_tokens},
        }
        url = f"{API_ROOT}/{self.model}:streamGenerateContent?alt=sse"
        headers = {"x-goog-api-key": self.api_key, "Content-Type": "application/json"}
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                async with client.stream("POST", url, json=body, headers=headers) as resp:
                    if resp.status_code != 200:
                        raise http_error_message("Gemini", resp.status_code, (await resp.aread()).decode(errors="ignore"))
                    async for line in resp.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        payload = json.loads(line[5:].strip())
                        for cand in payload.get("candidates", []):
                            for part in cand.get("content", {}).get("parts", []):
                                if part.get("text") and not part.get("thought"):
                                    yield part["text"]
                            if cand.get("finishReason") == "SAFETY":
                                yield "\n\n_(Response stopped by the provider's safety filter.)_"
        except httpx.TimeoutException as exc:
            raise LLMError("Gemini took too long to respond. Please retry.", 504) from exc
        except httpx.HTTPError as exc:
            raise LLMError(f"Could not reach Gemini: {exc.__class__.__name__}.", 502) from exc
