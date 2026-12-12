// All chat state + actions in one hook: conversations, messages, streaming, stop, regenerate, retry.
import { useCallback, useEffect, useRef, useState } from "react";
import { api, streamChat } from "../lib/api";
import type { Conversation, Message, Mode } from "../lib/types";

interface ChatError {
  message: string;
  retry: { kind: "resend"; text: string } | { kind: "regenerate" } | null;
}

const localId = () => `local-${Math.random().toString(36).slice(2)}`;
const nowIso = () => new Date().toISOString();

export function useChat(defaultMode: Mode) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [convLoading, setConvLoading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<ChatError | null>(null);
  const [mode, setModeState] = useState<Mode>(defaultMode);
  const abortRef = useRef<AbortController | null>(null);
  const activeRef = useRef<string | null>(null);
  activeRef.current = activeId;

  useEffect(() => setModeState(defaultMode), [defaultMode]);

  // ---- conversation list (with debounced search) ----
  const refreshList = useCallback(async (q = search) => {
    try {
      setConversations(await api.listConversations(q.trim() || undefined));
    } catch (e) {
      setError({ message: (e as Error).message, retry: null });
    } finally {
      setListLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(() => refreshList(search), 200);
    return () => clearTimeout(t);
  }, [search, refreshList]);

  const loadConversation = useCallback(async (id: string) => {
    const c = await api.getConversation(id);
    if (activeRef.current === id) {
      setMessages(c.messages);
      setModeState(c.mode);
    }
  }, []);

  const selectConversation = useCallback(async (id: string) => {
    abortRef.current?.abort();
    setActiveId(id);
    activeRef.current = id;
    setError(null);
    setConvLoading(true);
    setMessages([]);
    try {
      await loadConversation(id);
    } catch (e) {
      setError({ message: (e as Error).message, retry: null });
    } finally {
      setConvLoading(false);
    }
  }, [loadConversation]);

  const newChat = useCallback(() => {
    abortRef.current?.abort();
    setActiveId(null);
    setMessages([]);
    setError(null);
  }, []);

  // ---- streaming core ----
  const run = useCallback(async (opts: { text?: string; regenerate?: boolean }) => {
    if (streaming) return;
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    const assistantLocal = localId();
    const userLocal = localId();
    let gotMeta = false;
    let convId = activeRef.current;

    setMessages((prev) => {
      let next = prev;
      if (opts.regenerate) {
        const lastUser = next.map((m) => m.role).lastIndexOf("user");
        next = next.slice(0, lastUser + 1);
      } else if (opts.text) {
        next = [...next, { id: userLocal, role: "user", content: opts.text, meta: {}, feedback: null, created_at: nowIso() }];
      }
      return [...next, { id: assistantLocal, role: "assistant", content: "", meta: { mode }, feedback: null, created_at: nowIso() }];
    });
    setStreaming(true);

    const patchAssistant = (fn: (m: Message) => Message) =>
      setMessages((prev) => prev.map((m) => (m.id === assistantLocal ? fn(m) : m)));

    try {
      await streamChat(
        { conversation_id: convId, message: opts.text, mode, regenerate: opts.regenerate },
        {
          onMeta: (m) => {
            gotMeta = true;
            convId = m.conversation.id;
            if (!activeRef.current) {
              activeRef.current = convId;
              setActiveId(convId);
            }
            setMessages((prev) => prev.map((x) => (x.id === userLocal ? m.user_message : x)));
            patchAssistant((x) => ({ ...x, meta: { ...x.meta, live_data: m.live_data } }));
            setConversations((prev) => {
              const existing = prev.find((c) => c.id === m.conversation.id);
              const updated = { ...(existing ?? { created_at: nowIso() }), ...m.conversation, updated_at: nowIso() } as Conversation;
              return [updated, ...prev.filter((c) => c.id !== m.conversation.id)];
            });
          },
          onDelta: (t) => patchAssistant((x) => ({ ...x, content: x.content + t })),
          onDone: (d) => {
            if (d.message) setMessages((prev) => prev.map((x) => (x.id === assistantLocal ? d.message! : x)));
            else setMessages((prev) => prev.filter((x) => x.id !== assistantLocal));
          },
          onError: (msg) => {
            setMessages((prev) =>
              prev
                .filter((x) => !(x.id === assistantLocal && !x.content))
                .filter((x) => gotMeta || x.id !== userLocal),
            );
            setError({
              message: msg,
              retry: gotMeta || opts.regenerate ? { kind: "regenerate" } : opts.text ? { kind: "resend", text: opts.text } : null,
            });
          },
        },
        controller.signal,
      );
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        patchAssistant((x) => ({ ...x, meta: { ...x.meta, status: "stopped" } }));
        // The server saves the partial answer; reload to pick up real message ids.
        if (convId) {
          const id = convId;
          setTimeout(() => activeRef.current === id && loadConversation(id).catch(() => {}), 600);
        }
      } else {
        setError({ message: "The connection dropped while FINORA was answering.", retry: { kind: "regenerate" } });
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }, [streaming, mode, loadConversation]);

  const send = useCallback((text: string) => {
    const t = text.trim();
    if (t) void run({ text: t });
  }, [run]);

  const regenerate = useCallback(() => void run({ regenerate: true }), [run]);
  const stop = useCallback(() => abortRef.current?.abort(), []);

  const retry = useCallback(() => {
    if (!error?.retry) return;
    if (error.retry.kind === "resend") void run({ text: error.retry.text });
    else void run({ regenerate: true });
  }, [error, run]);

  // ---- conversation management ----
  const rename = useCallback(async (id: string, title: string) => {
    const c = await api.updateConversation(id, { title });
    setConversations((prev) => prev.map((x) => (x.id === id ? c : x)));
  }, []);

  const remove = useCallback(async (id: string) => {
    await api.deleteConversation(id);
    setConversations((prev) => prev.filter((x) => x.id !== id));
    if (activeRef.current === id) newChat();
  }, [newChat]);

  const clear = useCallback(async () => {
    if (!activeRef.current) return;
    abortRef.current?.abort();
    await api.clearConversation(activeRef.current);
    setMessages([]);
    setError(null);
  }, []);

  const setMode = useCallback(async (m: Mode) => {
    setModeState(m);
    const id = activeRef.current;
    if (id) {
      try {
        const c = await api.updateConversation(id, { mode: m });
        setConversations((prev) => prev.map((x) => (x.id === id ? c : x)));
      } catch (e) {
        setError({ message: (e as Error).message, retry: null });
      }
    }
  }, []);

  const setFeedback = useCallback(async (msg: Message, value: "up" | "down") => {
    if (typeof msg.id !== "number") return;
    const next = msg.feedback === value ? null : value;
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, feedback: next } : m)));
    try {
      await api.feedback(msg.id, next);
    } catch {
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, feedback: msg.feedback } : m)));
    }
  }, []);

  return {
    conversations, listLoading, search, setSearch, activeId, messages, convLoading, streaming, error,
    mode, setMode, selectConversation, newChat, send, stop, regenerate, retry, rename, remove, clear, setFeedback,
    dismissError: () => setError(null),
  };
}
