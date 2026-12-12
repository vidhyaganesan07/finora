"""Builds the configured LLM provider from settings."""
from ..config import Settings, get_settings
from .base import LLMNotConfigured, LLMProvider
from .gemini import GeminiProvider
from .openai_compat import OpenAICompatProvider


def build_provider(settings: Settings) -> LLMProvider:
    provider = settings.llm_provider.lower().strip()
    common = dict(
        model=settings.llm_model,
        temperature=settings.llm_temperature,
        max_tokens=settings.llm_max_output_tokens,
        timeout=settings.llm_timeout_seconds,
    )
    if provider == "gemini":
        if not settings.llm_api_key:
            raise LLMNotConfigured()
        return GeminiProvider(api_key=settings.llm_api_key, **common)
    if provider in ("openai", "openai_compatible", "groq", "openrouter", "ollama"):
        # Ollama needs no real key; any placeholder works.
        if not settings.llm_api_key and provider != "ollama":
            raise LLMNotConfigured()
        return OpenAICompatProvider(api_key=settings.llm_api_key or "ollama", base_url=settings.llm_base_url, **common)
    raise LLMNotConfigured(f"Unknown LLM_PROVIDER '{settings.llm_provider}'.")


def get_llm() -> LLMProvider:
    """FastAPI dependency. Tests override this with a fake provider."""
    return build_provider(get_settings())


def describe_llm(settings: Settings) -> dict:
    try:
        p = build_provider(settings)
        return {"configured": True, "provider": p.name, "model": p.model}
    except LLMNotConfigured:
        return {"configured": False, "provider": settings.llm_provider, "model": None}
