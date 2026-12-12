import { useEffect, useRef, useState } from "react";
import { ArrowUp, Square } from "lucide-react";

interface Props {
  onSend: (text: string) => void;
  onStop: () => void;
  streaming: boolean;
  disabled?: boolean;
  maxLength?: number;
}

export default function Composer({ onSend, onStop, streaming, disabled, maxLength = 4000 }: Props) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  // auto-grow up to ~8 lines
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [text]);

  const submit = () => {
    if (!text.trim() || streaming || disabled) return;
    onSend(text);
    setText("");
  };

  const over = text.length > maxLength;

  return (
    <form
      className="mx-auto w-full max-w-3xl"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex items-end gap-2 rounded-2xl border border-line bg-card p-2 pl-4 transition-colors focus-within:border-lineStrong">
        <label htmlFor="composer" className="sr-only">Message FINORA</label>
        <textarea
          id="composer"
          ref={ref}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Ask FINORA about money, markets, saving or investing..."
          className="max-h-[220px] flex-1 resize-none bg-transparent py-2 text-[15px] leading-relaxed text-paper placeholder:text-muted focus:outline-none"
          disabled={disabled}
        />
        {streaming ? (
          <button type="button" onClick={onStop} aria-label="Stop generating"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-lineStrong text-paper transition-colors hover:bg-surface">
            <Square className="h-3.5 w-3.5 fill-current" />
          </button>
        ) : (
          <button type="submit" aria-label="Send message" disabled={!text.trim() || over || disabled}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-ink transition-colors hover:bg-accent2 disabled:bg-surface disabled:text-muted">
            <ArrowUp className="h-5 w-5" strokeWidth={2.4} />
          </button>
        )}
      </div>
      <p className="mt-2 px-1 text-center text-[12px] text-muted">
        {over ? (
          <span className="text-accent2">Message is too long ({text.length}/{maxLength} characters).</span>
        ) : (
          <>Educational information, not financial advice. FINORA never asks for OTPs, PINs or passwords.</>
        )}
      </p>
    </form>
  );
}
