import { useEffect, useRef } from "react";
import { AlertTriangle, RotateCcw, X } from "lucide-react";
import type { Message } from "../lib/types";
import MessageBubble from "./MessageBubble";

interface Props {
  messages: Message[];
  loading: boolean;
  streaming: boolean;
  error: { message: string; retry: unknown } | null;
  onRetry: () => void;
  onDismissError: () => void;
  onRegenerate: () => void;
  onFeedback: (m: Message, v: "up" | "down") => void;
}

export default function MessageList({ messages, loading, streaming, error, onRetry, onDismissError, onRegenerate, onFeedback }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  // Keep the view pinned to the bottom while streaming, unless the user scrolled up to read.
  useEffect(() => {
    const el = scroller.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [messages, error]);

  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto"
      onScroll={(e) => {
        const el = e.currentTarget;
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      }}>
      <div className="mx-auto w-full max-w-3xl space-y-7 px-4 py-8 sm:px-6" aria-live="polite">
        {loading && (
          <div className="space-y-6" aria-label="Loading conversation">
            <div className="ml-auto h-10 w-2/5 skeleton" />
            <div className="space-y-2"><div className="h-4 w-3/4 skeleton" /><div className="h-4 w-full skeleton" /><div className="h-4 w-2/3 skeleton" /></div>
          </div>
        )}
        {messages.map((m, i) => (
          <MessageBubble key={m.id} message={m} isLast={i === messages.length - 1} streaming={streaming}
            onRegenerate={onRegenerate} onFeedback={onFeedback} />
        ))}
        {error && (
          <div role="alert" className="flex animate-rise items-start gap-3 rounded-xl border border-accent/40 bg-accent/[0.06] px-4 py-3 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
            <p className="flex-1 text-paper">{error.message}</p>
            {Boolean(error.retry) && (
              <button type="button" onClick={onRetry} className="flex items-center gap-1.5 rounded-md bg-paper px-2.5 py-1 text-[13px] font-medium text-ink hover:bg-white">
                <RotateCcw className="h-3.5 w-3.5" /> Retry
              </button>
            )}
            <button type="button" onClick={onDismissError} aria-label="Dismiss error" className="text-muted hover:text-paper">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
