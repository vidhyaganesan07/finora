// Thin client for the FINORA FastAPI backend. No secrets live here.
import type { Conversation, HistoryData, Health, LiveCard, Message, Mode, Preferences, QuoteCard, FxCard } from "./types";

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...init });
  } catch {
    throw new ApiError("Can't reach the FINORA server. Check that the backend is running on port 8000.", 0);
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof body.detail === "string" ? body.detail : Array.isArray(body.detail) ? body.detail[0]?.msg : null;
    throw new ApiError(detail || `Request failed (HTTP ${res.status}).`, res.status);
  }
  return body as T;
}

export const api = {
  health: () => request<Health>("/api/health"),
  listConversations: (q?: string) =>
    request<Conversation[]>(`/api/conversations${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  getConversation: (id: string) => request<Conversation & { messages: Message[] }>(`/api/conversations/${id}`),
  createConversation: (mode: Mode) =>
    request<Conversation>("/api/conversations", { method: "POST", body: JSON.stringify({ mode }) }),
  updateConversation: (id: string, patch: { title?: string; mode?: Mode }) =>
    request<Conversation>(`/api/conversations/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  deleteConversation: (id: string) => request<void>(`/api/conversations/${id}`, { method: "DELETE" }),
  clearConversation: (id: string) => request<void>(`/api/conversations/${id}/messages`, { method: "DELETE" }),
  feedback: (id: number, feedback: "up" | "down" | null) =>
    request<Message>(`/api/messages/${id}/feedback`, { method: "POST", body: JSON.stringify({ feedback }) }),
  getPreferences: () => request<Preferences>("/api/preferences"),
  savePreferences: (p: Partial<Preferences>) =>
    request<Preferences>("/api/preferences", { method: "PUT", body: JSON.stringify(p) }),
  quote: (symbol: string) => request<QuoteCard>(`/api/market?type=quote&symbol=${encodeURIComponent(symbol)}`),
  history: (symbol: string, days = 60) =>
    request<HistoryData>(`/api/market?type=history&symbol=${encodeURIComponent(symbol)}&days=${days}`),
  fx: (from: string, to: string) =>
    request<FxCard>(`/api/market?type=fx&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
};

// ---- Streaming chat (server-sent events over a POST request) ----------------
export interface StreamHandlers {
  onMeta: (m: { conversation: { id: string; title: string; mode: Mode }; user_message: Message; live_data: LiveCard[]; redacted: string[] }) => void;
  onDelta: (text: string) => void;
  onDone: (d: { message: Message | null; status: string }) => void;
  onError: (message: string) => void;
}

export async function streamChat(
  body: { conversation_id?: string | null; message?: string; mode?: Mode; regenerate?: boolean },
  handlers: StreamHandlers,
  signal: AbortSignal,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, stream: true }),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    handlers.onError("Can't reach the FINORA server. Check that the backend is running on port 8000.");
    return;
  }
  if (!res.ok || !res.body) {
    const b = await res.json().catch(() => ({}));
    const detail = typeof b.detail === "string" ? b.detail : Array.isArray(b.detail) ? b.detail[0]?.msg : null;
    handlers.onError(detail || `The server returned HTTP ${res.status}.`);
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      let event = "message";
      let data = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      if (!data) continue;
      const payload = JSON.parse(data);
      if (event === "meta") handlers.onMeta(payload);
      else if (event === "delta") handlers.onDelta(payload.text);
      else if (event === "done") handlers.onDone(payload);
      else if (event === "error") handlers.onError(payload.message);
    }
  }
}
