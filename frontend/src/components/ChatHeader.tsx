import { useState } from "react";
import { ChartCandlestick, Eraser, Menu } from "lucide-react";
import type { Health, Mode } from "../lib/types";
import { modeLabel } from "../lib/types";

interface Props {
  onMenu: () => void;
  mode: Mode;
  health: Health | null;
  healthError: boolean;
  canClear: boolean;
  onClear: () => Promise<void>;
  onMarkets: () => void;
}

export default function ChatHeader({ onMenu, mode, health, healthError, canClear, onClear, onMarkets }: Props) {
  const [confirm, setConfirm] = useState(false);
  const online = !healthError && health?.status === "ok";
  const llmReady = health?.llm.configured;
  const statusText = healthError ? "Server offline" : !health ? "Connecting" : llmReady ? "AI Finance Companion" : "AI model not configured";
  const dot = healthError || llmReady === false ? "bg-accent" : online ? "bg-emerald-400" : "bg-muted";

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-line px-3 sm:px-6">
      <button type="button" onClick={onMenu} aria-label="Open sidebar" className="rounded-md p-2 text-muted hover:text-paper md:hidden">
        <Menu className="h-5 w-5" />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-xl tracking-[0.02em] text-paper md:hidden">FINORA</span>
          <span className="flex items-center gap-1.5 text-[13px] text-muted" title={health?.llm.model ? `${health.llm.provider} · ${health.llm.model}` : undefined}>
            <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />
            <span className="truncate">{statusText}</span>
          </span>
        </div>
      </div>
      <span className="hidden rounded-full border border-line px-3 py-1 text-[12.5px] text-paper/85 sm:inline">
        {modeLabel(mode)}
      </span>
      <button type="button" onClick={onMarkets} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] text-muted transition-colors hover:bg-surface hover:text-paper">
        <ChartCandlestick className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Markets</span>
      </button>
      {confirm ? (
        <span className="flex items-center gap-1 text-[13px]">
          <button type="button" onClick={async () => { setConfirm(false); await onClear(); }}
            className="rounded-md bg-accent px-2.5 py-1 font-medium text-ink hover:bg-accent2">Clear messages</button>
          <button type="button" onClick={() => setConfirm(false)} className="rounded-md px-2 py-1 text-muted hover:text-paper">Cancel</button>
        </span>
      ) : (
        <button type="button" disabled={!canClear} onClick={() => setConfirm(true)} aria-label="Clear conversation"
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] text-muted transition-colors hover:bg-surface hover:text-paper disabled:pointer-events-none disabled:opacity-30">
          <Eraser className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Clear</span>
        </button>
      )}
    </header>
  );
}
