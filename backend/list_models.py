"""Prints the Gemini models your API key can use, plus the model set in .env."""
import httpx

from app.config import get_settings

settings = get_settings()
print("LLM_PROVIDER in .env :", settings.llm_provider)
print("LLM_MODEL in .env    :", repr(settings.llm_model))
print("API key found        :", bool(settings.llm_api_key))
print()

resp = httpx.get(
    "https://generativelanguage.googleapis.com/v1beta/models",
    headers={"x-goog-api-key": settings.llm_api_key},
    params={"pageSize": 1000},
    timeout=20,
)
if resp.status_code != 200:
    print("Gemini error", resp.status_code, resp.text[:300])
else:
    print("Models your key can use for chat:")
    for m in resp.json().get("models", []):
        if "generateContent" in m.get("supportedGenerationMethods", []):
            print("  ", m["name"].removeprefix("models/"))