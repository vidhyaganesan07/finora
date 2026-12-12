"""API endpoint tests."""
import json

from app.llm import get_llm
from app.main import app


def parse_sse(text: str) -> list[tuple[str, dict]]:
    events = []
    for block in text.strip().split("\n\n"):
        lines = block.split("\n")
        event = lines[0].removeprefix("event: ")
        data = json.loads(lines[1].removeprefix("data: "))
        events.append((event, data))
    return events


# --- health ---------------------------------------------------------------
def test_health_reports_config_without_secrets(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert body["llm"]["configured"] is False  # no key in test env
    assert body["market"]["configured"] is False
    assert "api_key" not in json.dumps(body).lower()


# --- conversations CRUD ----------------------------------------------------
def test_conversation_crud(client):
    r = client.post("/api/conversations", json={"title": "Budget plan", "mode": "personal_finance"})
    assert r.status_code == 201
    cid = r.json()["id"]

    assert any(c["id"] == cid for c in client.get("/api/conversations").json())

    r = client.patch(f"/api/conversations/{cid}", json={"title": "  Renamed  "})
    assert r.status_code == 200 and r.json()["title"] == "Renamed"

    r = client.get(f"/api/conversations/{cid}")
    assert r.status_code == 200 and r.json()["messages"] == []

    assert client.delete(f"/api/conversations/{cid}").status_code == 204
    assert client.get(f"/api/conversations/{cid}").status_code == 404


def test_conversation_validation(client):
    assert client.post("/api/conversations", json={"mode": "crypto_gambling"}).status_code == 422
    cid = client.post("/api/conversations", json={}).json()["id"]
    assert client.patch(f"/api/conversations/{cid}", json={"title": "   "}).status_code == 422
    assert client.patch(f"/api/conversations/{cid}", json={}).status_code == 422
    assert client.patch("/api/conversations/doesnotexist", json={"title": "x"}).status_code == 404


def test_search_conversations_by_title_and_content(client):
    client.post("/api/chat", json={"message": "What is an emergency fund?", "stream": False})
    client.post("/api/chat", json={"message": "Explain RSI indicator", "stream": False})
    titles = [c["title"] for c in client.get("/api/conversations", params={"q": "emergency"}).json()]
    assert titles == ["What is an emergency fund?"]
    # matches message content (fake reply contains "Saving")
    assert len(client.get("/api/conversations", params={"q": "setting money aside"}).json()) == 2


# --- chat -------------------------------------------------------------------
def test_chat_creates_conversation_and_persists(client, fake_llm):
    r = client.post("/api/chat", json={"message": "How do I start saving money?", "mode": "saving", "stream": False})
    assert r.status_code == 200
    data = r.json()
    cid = data["conversation"]["id"]
    assert data["conversation"]["title"] == "How do I start saving money?"
    assert data["message"]["role"] == "assistant"
    assert "Key insight" in data["message"]["content"]

    detail = client.get(f"/api/conversations/{cid}").json()
    assert [m["role"] for m in detail["messages"]] == ["user", "assistant"]
    assert detail["mode"] == "saving"


def test_chat_keeps_context(client, fake_llm):
    cid = client.post("/api/chat", json={"message": "What is a SIP?", "stream": False}).json()["conversation"]["id"]
    client.post("/api/chat", json={"conversation_id": cid, "message": "And how is it taxed?", "stream": False})
    sent = fake_llm.calls[-1]["messages"]
    assert [m.role for m in sent] == ["user", "assistant", "user"]
    assert sent[0].content == "What is a SIP?"


def test_chat_streaming_events(client):
    with client.stream("POST", "/api/chat", json={"message": "Explain compound interest"}) as r:
        assert r.status_code == 200
        body = "".join(r.iter_text())
    events = parse_sse(body)
    names = [e for e, _ in events]
    assert names[0] == "meta" and names[-1] == "done" and "delta" in names
    streamed = "".join(d["text"] for e, d in events if e == "delta")
    assert streamed == events[-1][1]["message"]["content"]
    assert events[-1][1]["status"] == "complete"


def test_chat_validation(client):
    assert client.post("/api/chat", json={"message": "   ", "stream": False}).status_code == 422
    assert client.post("/api/chat", json={"message": "x" * 5000, "stream": False}).status_code == 422
    assert client.post("/api/chat", json={"message": "hi", "mode": "nope", "stream": False}).status_code == 422
    assert client.post("/api/chat", json={"conversation_id": "missing", "message": "hi", "stream": False}).status_code == 404


def test_regenerate_replaces_last_answer(client, fake_llm):
    cid = client.post("/api/chat", json={"message": "What is an ETF?", "stream": False}).json()["conversation"]["id"]
    fake_llm.reply = "Second version of the answer."
    r = client.post("/api/chat", json={"conversation_id": cid, "regenerate": True, "stream": False})
    assert r.status_code == 200
    msgs = client.get(f"/api/conversations/{cid}").json()["messages"]
    assert [m["role"] for m in msgs] == ["user", "assistant"]
    assert msgs[1]["content"].strip() == "Second version of the answer."


def test_clear_and_feedback(client):
    data = client.post("/api/chat", json={"message": "Define inflation", "stream": False}).json()
    cid, mid = data["conversation"]["id"], data["message"]["id"]
    r = client.post(f"/api/messages/{mid}/feedback", json={"feedback": "up"})
    assert r.status_code == 200 and r.json()["feedback"] == "up"
    assert client.post(f"/api/messages/{mid}/feedback", json={"feedback": "meh"}).status_code == 422
    assert client.delete(f"/api/conversations/{cid}/messages").status_code == 204
    assert client.get(f"/api/conversations/{cid}").json()["messages"] == []


def test_chat_without_llm_key_returns_clear_503(client):
    app.dependency_overrides.pop(get_llm)  # use the real factory: no key configured in tests
    r = client.post("/api/chat", json={"message": "Hello", "stream": False})
    assert r.status_code == 503
    assert "LLM_API_KEY" in r.json()["detail"]


# --- preferences --------------------------------------------------------------
def test_preferences_default_and_update(client):
    p = client.get("/api/preferences").json()
    assert p["currency"] == "INR" and p["country"] == "India"
    r = client.put("/api/preferences", json={"currency": "USD", "country": "United States"})
    assert r.status_code == 200 and r.json()["currency"] == "USD"
    assert client.put("/api/preferences", json={"currency": "dollars"}).status_code == 422


# --- market -------------------------------------------------------------------
def test_market_unconfigured_is_honest(client):
    r = client.get("/api/market", params={"type": "quote", "symbol": "RELIANCE.BSE"})
    assert r.status_code == 503
    assert "not configured" in r.json()["detail"]


def test_market_with_provider(market_client):
    q = market_client.get("/api/market", params={"symbol": "tcs.bse"}).json()
    assert q["symbol"] == "TCS.BSE" and q["source"]["name"] == "Test Feed" and q["last_updated"]
    h = market_client.get("/api/market", params={"type": "history", "symbol": "TCS.BSE"}).json()
    assert len(h["points"]) == 5
    fx = market_client.get("/api/market", params={"type": "fx", "from": "usd", "to": "inr"}).json()
    assert fx["rate"] == 85.1
    assert market_client.get("/api/market", params={"symbol": "DROP TABLE;"}).status_code == 422
    assert market_client.get("/api/market", params={"type": "quote"}).status_code == 422


def test_rate_limit(client):
    from app.safety import get_limiter

    limiter = get_limiter()
    old = limiter.limit
    limiter.limit = 2
    try:
        codes = [client.get("/api/market", params={"symbol": "AAPL"}).status_code for _ in range(3)]
        assert codes[-1] == 429
    finally:
        limiter.limit = old
