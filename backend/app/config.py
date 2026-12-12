"""Application settings, loaded from environment variables / .env.

All secrets (LLM keys, market-data keys) live here on the server only.
They are never sent to the frontend.
"""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # --- LLM ---------------------------------------------------------------
    # "gemini" | "openai" (any OpenAI-compatible API: OpenAI, Groq, OpenRouter, Ollama...)
    llm_provider: str = "gemini"
    llm_model: str = ""  # blank -> provider default
    llm_api_key: str = ""
    llm_base_url: str = ""  # only used by the "openai" provider; blank -> https://api.openai.com/v1
    llm_temperature: float = 0.4
    llm_max_output_tokens: int = 2048
    llm_timeout_seconds: float = 60.0

    # --- Market data ---------------------------------------------------------
    # "none" | "alphavantage"
    market_provider: str = "none"
    market_api_key: str = ""
    market_cache_seconds: int = 60

    # --- App -----------------------------------------------------------------
    database_url: str = "sqlite:///./finora.db"  # swap for postgresql+psycopg://... later
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    rate_limit_per_minute: int = 20  # chat + market requests per client IP
    max_history_messages: int = 20  # how many past messages are sent to the LLM
    max_message_chars: int = 4000

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
