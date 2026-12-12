"""Chatbot behaviour tests: modes, safety rules, grounding and redaction."""
from datetime import datetime, timezone

from app.market.service import extract_market_requests
from app.prompts import MODES, build_system_prompt
from app.safety import redact_sensitive


def test_modes_change_system_prompt():
    prompts = {m: build_system_prompt(m, "India", "INR") for m in MODES}
    assert len(set(prompts.values())) == len(MODES)  # every mode yields a different prompt
    assert "TRADING mode" in prompts["trading"] and "position sizing" in prompts["trading"]
    assert "SAVING mode" in prompts["saving"] and "emergency funds" in prompts["saving"]


def test_system_prompt_contains_safety_rules():
    p = build_system_prompt("investing", "India", "INR", now=datetime(2026, 1, 1, tzinfo=timezone.utc))
    for phrase in ["NOT a licensed financial adviser", "Never guarantee profits", "NEVER invent real-time prices",
                   "Never ask for passwords, OTPs", "Verified data", "cannot execute trades"]:
        assert phrase in p
    assert "LIVE DATA: none available" in p
    assert "₹" in p and "2026-01-01" in p


def test_currency_preference_reaches_prompt():
    assert "preferred currency = USD" in build_system_prompt("saving", "United States", "USD")


def test_mode_is_sent_to_llm(client, fake_llm):
    client.post("/api/chat", json={"message": "Explain support and resistance", "mode": "trading", "stream": False})
    assert "TRADING mode" in fake_llm.calls[-1]["system"]


def test_ticker_extraction():
    reqs = extract_market_requests("Compare RELIANCE.BSE with TCS.BSE and $AAPL. Also USD/INR rate?")
    assert ("quote", "RELIANCE.BSE") in reqs and ("quote", "TCS.BSE") in reqs and ("quote", "AAPL") in reqs
    assert extract_market_requests("What is a stock?") == []


def test_live_data_is_grounded_with_source(market_client, fake_llm):
    r = market_client.post("/api/chat", json={"message": "What is RELIANCE.BSE trading at?", "stream": False})
    system = fake_llm.calls[-1]["system"]
    assert "LIVE DATA (fetched by the FINORA server" in system and "Test Feed" in system and "2500.5" in system
    cards = r.json()["message"]["meta"]["live_data"]
    assert cards[0]["source"]["name"] == "Test Feed" and cards[0]["last_updated"] == "2026-12-10"


def test_live_data_unavailable_is_stated(client, fake_llm):
    r = client.post("/api/chat", json={"message": "Price of TCS.BSE now?", "stream": False})
    assert "LIVE DATA UNAVAILABLE" in fake_llm.calls[-1]["system"]
    assert r.json()["message"]["meta"]["live_data"][0]["kind"] == "unavailable"


def test_redacts_credentials():
    text, kinds = redact_sensitive("my OTP is 482913 and upi pin: 1234, card 4111 1111 1111 1111")
    assert "482913" not in text and "1234," not in text and "4111" not in text
    assert set(kinds) == {"credential", "card_number"}
    clean, none = redact_sensitive("I invest ₹5000 every month for 10 years at 12%")
    assert none == [] and "5000" in clean


def test_credentials_never_stored_or_sent(client, fake_llm):
    r = client.post("/api/chat", json={"message": "Is it safe? my net banking password is Hunter2!", "stream": False})
    cid = r.json()["conversation"]["id"]
    stored = client.get(f"/api/conversations/{cid}").json()["messages"][0]
    assert "Hunter2" not in stored["content"] and stored["meta"]["redacted"] == ["credential"]
    assert all("Hunter2" not in m.content for m in fake_llm.calls[-1]["messages"])
    assert "redacted before reaching you" in fake_llm.calls[-1]["system"]
