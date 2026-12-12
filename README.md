# FINORA — AI Financial Companion

**Make Smarter Money Moves.**

FINORA is an AI-powered finance chatbot that explains personal finance, saving, investing, trading and markets in plain English. It has a React + TypeScript frontend, a FastAPI backend, SQLite storage, a pluggable LLM layer, and optional live market data.

> FINORA is an educational and research assistant, not a licensed financial adviser or broker.

---

## Features

- **Streaming AI chat** with conversation memory, stop generation, regenerate, copy and thumbs up/down feedback.
- **Six finance modes** (Personal Finance, Saving, Investing, Trading, Market Analysis, Financial Education). Each mode injects different instructions into the system prompt, so it changes how the model answers.
- **Rich answers:** Markdown, tables, LaTeX formulas (KaTeX), key-insight callouts, source links and Recharts charts. The model emits charts as validated ```chart JSON blocks.
- **Conversations:** create, rename, search (titles and message text), delete, clear. Stored in SQLite.
- **Preferences:** display name, country, currency (INR by default) and default mode. These are fed into the prompt.
- **Source-grounded market data (optional):** write a ticker like `RELIANCE.BSE`, `$AAPL` or `USD/INR` in chat. The server fetches it from the configured provider and gives it to the model as "verified data" with source and last-updated time. If no provider is configured, or the fetch fails, FINORA says live data is unavailable. It never makes up prices.
- **Safety:** finance safety rules in the system prompt (no guaranteed returns, no buy/sell calls, outdated-info warnings, data labelled as verified/historical/estimate/AI analysis). OTPs, PINs, passwords and card numbers are **redacted before they are stored or sent to the LLM**. Rate limiting, input validation, secure Markdown (raw HTML is never rendered) and keys kept on the server only.
- **Responsive UI** with a mobile drawer, loading skeletons, a typing indicator, error states with retry, and `prefers-reduced-motion` support.

## Project structure

```
finora/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, security headers, serves frontend/dist
│   │   ├── config.py            # settings from .env
│   │   ├── database.py          # SQLAlchemy engine (SQLite -> PostgreSQL by changing DATABASE_URL)
│   │   ├── models.py            # Conversation, Message, Preference tables
│   │   ├── schemas.py           # request/response validation
│   │   ├── prompts.py           # finance system prompt, modes, trusted sources
│   │   ├── safety.py            # credential redaction + rate limiter
│   │   ├── llm/                 # provider abstraction: gemini.py, openai_compat.py, factory.py
│   │   ├── market/              # market-data abstraction: alphavantage.py, service.py (grounding)
│   │   └── routers/             # chat.py, conversations.py, market.py, meta.py (health/preferences)
│   ├── tests/                   # pytest: API endpoints + chatbot behaviour
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── App.tsx
    │   ├── hooks/useChat.ts     # chat state, streaming, stop/regenerate/retry
    │   ├── lib/                 # api client (SSE), types, formatting
    │   └── components/          # Sidebar, ChatHeader, WelcomeScreen, MessageList, MessageBubble,
    │                            # MarkdownContent, ChartBlock, LiveDataCards, Composer,
    │                            # SettingsModal, MarketPanel, Modal, TypingIndicator
    ├── package.json
    └── vite.config.ts           # proxies /api to the backend in development
```

## Requirements

- Python 3.10 or newer
- Node.js 18 or newer
- An LLM API key. Google Gemini has a free tier: https://aistudio.google.com/apikey. Any OpenAI-compatible API also works (OpenAI, Groq, OpenRouter, or a local Ollama with no key).

---

## Setup (Windows PowerShell)

### Step 1 — Backend

Open a terminal in the `finora\backend` folder.

**Terminal:**

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

> If `Activate.ps1` is blocked, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.
> On macOS/Linux use `source .venv/bin/activate` and `cp .env.example .env`.

### Step 2 — Add your LLM key

Open `backend\.env` in VS Code and set (for Gemini):

```env
LLM_PROVIDER=gemini
LLM_API_KEY=your-gemini-key-here
LLM_MODEL=gemini-2.5-flash
```

Or for an OpenAI-compatible provider:

```env
LLM_PROVIDER=openai
LLM_API_KEY=your-key
LLM_MODEL=gpt-4o-mini
LLM_BASE_URL=https://api.openai.com/v1
```

### Step 3 — Run the tests (optional, no key needed)

**Terminal** (in `backend`, with the venv active):

```powershell
python -m pytest -q
```

### Step 4 — Start the backend

**Terminal:**

```powershell
python -m uvicorn app.main:app --reload --port 8000
```

Check http://localhost:8000/api/health. `"llm": {"configured": true, ...}` means the key was picked up. API docs are at http://localhost:8000/docs.

### Step 5 — Start the frontend

Open a **second** terminal in `finora\frontend`.

**Terminal:**

```powershell
npm install
npm run dev
```

Open http://localhost:5173. Vite forwards `/api` requests to the backend on port 8000.

### Optional — Live market data

1. Get a free Alpha Vantage key: https://www.alphavantage.co/support/#api-key
2. In `backend\.env` set:

```env
MARKET_PROVIDER=alphavantage
MARKET_API_KEY=your-alpha-vantage-key
```

3. Restart the backend. Use **Markets** in the header, or write a symbol in chat, e.g. *"What is TCS.BSE trading at?"*.

Notes: Alpha Vantage's free tier has a small daily quota and gives end-of-day/delayed data, not a real-time feed. Indian stocks use the `.BSE` suffix. To add another provider, subclass `MarketProvider` in `backend/app/market/base.py` and register it in `market/service.py`.

### Optional — Single-server production run

**Terminal:**

```powershell
cd frontend
npm run build
cd ..\backend
python -m uvicorn app.main:app --port 8000
```

When `frontend/dist` exists, FastAPI serves the built app at http://localhost:8000.

---

## API

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/chat` | Send a message (`{conversation_id?, message, mode?, regenerate?, stream?}`). Streams SSE events `meta`, `delta`, `done`, `error`; `stream:false` returns JSON. |
| GET | `/api/conversations?q=` | List or search conversations |
| POST | `/api/conversations` | Create a conversation |
| GET | `/api/conversations/{id}` | Conversation with messages |
| PATCH | `/api/conversations/{id}` | Rename / change mode |
| DELETE | `/api/conversations/{id}` | Delete a conversation |
| DELETE | `/api/conversations/{id}/messages` | Clear messages |
| POST | `/api/messages/{id}/feedback` | `{"feedback": "up" \| "down" \| null}` |
| GET/PUT | `/api/preferences` | Name, country, currency, default mode |
| GET | `/api/health` | Server, database, LLM and market-provider status (never shows keys) |
| GET | `/api/market?type=quote&symbol=` | Quote. Also `type=history&symbol=&days=` and `type=fx&from=USD&to=INR` |

## Extending

- **New LLM provider:** subclass `LLMProvider` in `app/llm/base.py` (implement `stream()`), then add it in `app/llm/factory.py`.
- **PostgreSQL:** `python -m pip install "psycopg[binary]"` and set `DATABASE_URL=postgresql+psycopg://user:pass@localhost:5432/finora`.
- **Prompt / modes:** edit `app/prompts.py`. The trusted-source list there is the only set of links the model is allowed to cite.
- **Multi-instance deployments:** replace the in-memory rate limiter in `app/safety.py` with Redis.

## Known limitations

- Single local user (preferences use `user_id="local"`). Add authentication before hosting it publicly.
- The LLM can still make mistakes. The safety rules reduce risk but don't remove it. Always check important figures with official sources.
- Market indices like NIFTY 50/SENSEX depend on what the configured provider supports.
