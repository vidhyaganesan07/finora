import { useState } from "react";
import { Check, Copy, RotateCcw, ShieldAlert, ThumbsDown, ThumbsUp } from "lucide-react";
import type { Message } from "../lib/types";
import { modeLabel } from "../lib/types";
import MarkdownContent from "./MarkdownContent";
import LiveDataCards from "./LiveDataCards";
import TypingIndicator from "./TypingIndicator";

interface Props {
  message: Message;
  isLast: boolean;
  streaming: boolean;
  onRegenerate: () => void;
  onFeedback: (m: Message, v: "up" | "down") => void;
}

function IconButton({ label, onClick, active, children, disabled }: {
  label: string; onClick: () => void; active?: boolean; children: React.ReactNode; disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} aria-pressed={active}
      className={`rounded-md p-1.5 transition-colors disabled:opacity-40 ${active ? "text-accent2" : "text-muted hover:bg-surface hover:text-paper"}`}>
      {children}
    </button>
  );
}

export default function MessageBubble({ message, isLast, streaming, onRegenerate, onFeedback }: Props) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";
  const isStreamingThis = streaming && isLast && !isUser;

  if (isUser) {
    return (
      <div className="flex animate-rise justify-end">
        <div className="max-w-[85%] sm:max-w-[75%]">
          <div className="whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-surface px-4 py-2.5 text-[15px] leading-relaxed text-paper">
            {message.content}
          </div>
          {message.meta?.redacted?.length ? (
            <p className="mt-1.5 flex items-center justify-end gap-1 text-xs text-muted">
              <ShieldAlert className="h-3.5 w-3.5 text-accent2" aria-hidden />
              Sensitive details were removed before saving. Never share OTPs, PINs or passwords.
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked; ignore */
    }
  };

  const saved = typeof message.id === "number";
  const status = message.meta?.status;

  return (
    <div className="flex animate-rise gap-3">
      <div aria-hidden className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-paper font-display text-[15px] text-ink">
        F
      </div>
      <div className="min-w-0 flex-1">
        <p className="mb-1.5 text-[13px] text-muted">
          FINORA <span className="text-paper/30">/</span> {modeLabel(message.meta?.mode)}
        </p>
        <LiveDataCards cards={message.meta?.live_data ?? []} />
        {message.content ? (
          <MarkdownContent content={message.content} streaming={isStreamingThis} />
        ) : isStreamingThis ? (
          <TypingIndicator />
        ) : null}
        {status === "stopped" && <p className="mt-2 text-xs text-muted">Generation stopped.</p>}
        {status === "error" && message.meta?.error && (
          <p className="mt-2 text-xs text-accent2">Answer interrupted: {message.meta.error}</p>
        )}
        {!isStreamingThis && message.content && (
          <div className="mt-2 flex items-center gap-0.5">
            <IconButton label={copied ? "Copied" : "Copy answer"} onClick={copy}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </IconButton>
            {isLast && (
              <IconButton label="Regenerate answer" onClick={onRegenerate} disabled={streaming}>
                <RotateCcw className="h-4 w-4" />
              </IconButton>
            )}
            <IconButton label="Helpful" onClick={() => onFeedback(message, "up")} active={message.feedback === "up"} disabled={!saved}>
              <ThumbsUp className="h-4 w-4" />
            </IconButton>
            <IconButton label="Not helpful" onClick={() => onFeedback(message, "down")} active={message.feedback === "down"} disabled={!saved}>
              <ThumbsDown className="h-4 w-4" />
            </IconButton>
          </div>
        )}
      </div>
    </div>
  );
}
