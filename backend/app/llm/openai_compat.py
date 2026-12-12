"""OpenAI-compatible Chat Completions provider.

Works with OpenAI and any API that copies its format: Groq, OpenRouter,
Together, a local Ollama server (http://localhost:11434/v1), etc.
"""
import json
from collections.abc import AsyncIterator

import httpx

from .base import ChatMessage, LLMError, LLMProvider, http_error_message


class OpenAICompatProvider(LLMProvider):
    name = "openai"

    def __init__(self, api_key: str, model: str = "", base_url: str = "", temperature: float = 0.4,
                 max_tokens: int = 2048, timeout: float = 60.0):
        self.api_key = api_key
        self.model = model or "gpt-4o-mini"
        self.base_url = (base_url or "https://api.openai.com/v1").rstrip("/")
        self.temperature = temperature
        self.max_tokens = max_tokens
        self.timeout = timeout

    async def stream(self, system_prompt: str, messages: list[ChatMessage]) -> AsyncIterator[str]:
        body = {
            "model": self.model,
            "stream": True,
            "temperature": self.temperature,
            "max_tokens": self.max_tokens,
            "messages": [{"role": "system", "content": system_prompt}]
            + [{"role": m.role, "content": m.content} for m in messages],
        }
        headers = {"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"}
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                async with client.stream("POST", f"{self.base_url}/chat/completions", json=body, headers=headers) as resp:
                    if resp.status_code != 200:
                        raise http_error_message("LLM API", resp.status_code, (await resp.aread()).decode(errors="ignore"))
                    async for line in resp.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        data = line[5:].strip()
                        if data == "[DONE]":
                            break
                        payload = json.loads(data)
                        for choice in payload.get("choices", []):
                            text = (choice.get("delta") or {}).get("content")
                            if text:
                                yield text
        except httpx.TimeoutException as exc:
            raise LLMError("The LLM API took too long to respond. Please retry.", 504) from exc
        except httpx.HTTPError as exc:
            raise LLMError(f"Could not reach the LLM API: {exc.__class__.__name__}.", 502) from exc
