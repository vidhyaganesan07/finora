import { useEffect, useRef, useState } from "react";
import {
  BarChart3, BookOpen, CandlestickChart, Check, LineChart, MessageSquare, Pencil, PiggyBank, Plus, Search,
  Settings, Trash2, Wallet, X,
} from "lucide-react";
import type { Conversation, Mode } from "../lib/types";
import { MODES } from "../lib/types";
import { relativeTime } from "../lib/format";

const MODE_ICONS: Record<Mode, typeof Wallet> = {
  personal_finance: Wallet,
  saving: PiggyBank,
  investing: LineChart,
  trading: CandlestickChart,
  market_research: BarChart3,
  education: BookOpen,
};

interface Props {
  open: boolean;
  onClose: () => void;
  conversations: Conversation[];
  loading: boolean;
  activeId: string | null;
  search: string;
  onSearch: (q: string) => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRename: (id: string, title: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  mode: Mode;
  onMode: (m: Mode) => void;
  onSettings: () => void;
  displayName: string;
}

function ConversationRow({ c, active, onSelect, onRename, onDelete }: {
  c: Conversation; active: boolean; onSelect: () => void;
  onRename: (title: string) => Promise<void>; onDelete: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [title, setTitle] = useState(c.title);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setTitle(c.title), [c.title]);
  useEffect(() => { if (editing) inputRef.current?.select(); }, [editing]);

  const save = async () => {
    const t = title.trim();
    setEditing(false);
    if (t && t !== c.title) await onRename(t).catch(() => setTitle(c.title));
    else setTitle(c.title);
  };

  if (editing) {
    return (
      <form className="flex items-center gap-1 rounded-lg bg-surface px-2 py-1.5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <input ref={inputRef} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} onBlur={save}
          onKeyDown={(e) => e.key === "Escape" && (setTitle(c.title), setEditing(false))}
          aria-label="Conversation title" className="min-w-0 flex-1 bg-transparent text-sm text-paper focus:outline-none" />
        <button type="submit" aria-label="Save title" className="p-1 text-muted hover:text-paper"><Check className="h-4 w-4" /></button>
      </form>
    );
  }

  if (confirming) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-sm">
        <span className="text-paper/90">Delete this chat?</span>
        <span className="flex gap-1">
          <button type="button" onClick={() => void onDelete()} className="rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-ink hover:bg-accent2">Delete</button>
          <button type="button" onClick={() => setConfirming(false)} className="rounded-md px-2 py-0.5 text-xs text-muted hover:text-paper">Cancel</button>
        </span>
      </div>
    );
  }

  return (
    <div className={`group relative flex items-center rounded-lg transition-colors ${active ? "bg-surface" : "hover:bg-surface/60"}`}>
      {active && <span aria-hidden className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-accent" />}
      <button type="button" onClick={onSelect} aria-current={active ? "true" : undefined}
        className="min-w-0 flex-1 px-3 py-2 text-left">
        <span className={`block truncate text-sm ${active ? "text-paper" : "text-paper/80"}`}>{c.title}</span>
        <span className="block text-[11.5px] text-muted">{relativeTime(c.updated_at)}</span>
      </button>
      <span className="flex pr-1.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
        <button type="button" onClick={() => setEditing(true)} aria-label={`Rename ${c.title}`} className="rounded p-1.5 text-muted hover:text-paper">
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button type="button" onClick={() => setConfirming(true)} aria-label={`Delete ${c.title}`} className="rounded p-1.5 text-muted hover:text-accent2">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </span>
    </div>
  );
}

export default function Sidebar(p: Props) {
  return (
    <>
      {/* mobile overlay */}
      <div onClick={p.onClose} aria-hidden
        className={`fixed inset-0 z-30 bg-black/60 transition-opacity md:hidden ${p.open ? "opacity-100" : "pointer-events-none opacity-0"}`} />
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[288px] flex-col border-r border-line bg-ink transition-transform duration-300 ease-out md:static md:translate-x-0 ${p.open ? "translate-x-0" : "-translate-x-full"}`}
        aria-label="Sidebar"
      >
        <div className="flex items-center justify-between px-5 pt-5">
          <div>
            <p className="font-display text-[26px] leading-none tracking-[0.02em] text-paper">FINORA<span className="text-accent">.</span></p>
            <p className="mt-1 text-[12px] text-muted">Make Smarter Money Moves.</p>
          </div>
          <button type="button" onClick={p.onClose} aria-label="Close sidebar" className="rounded-md p-1.5 text-muted hover:text-paper md:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-3 pt-5">
          <button type="button" onClick={p.onNew}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-paper px-3 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-white">
            <Plus className="h-4 w-4" strokeWidth={2.5} /> New chat
          </button>
          <label className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-card px-3 py-2 focus-within:border-lineStrong">
            <Search className="h-4 w-4 text-muted" aria-hidden />
            <span className="sr-only">Search conversations</span>
            <input value={p.search} onChange={(e) => p.onSearch(e.target.value)} placeholder="Search conversations"
              className="min-w-0 flex-1 bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none" />
          </label>
        </div>

        <nav className="mt-4 min-h-0 flex-1 overflow-y-auto px-3" aria-label="Conversation history">
          <p className="px-2 pb-1.5 text-[12px] font-medium text-muted">Recent</p>
          {p.loading ? (
            <div className="space-y-2 px-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-9 skeleton" />)}</div>
          ) : p.conversations.length === 0 ? (
            <p className="flex items-start gap-2 px-2 py-2 text-[13px] text-muted">
              <MessageSquare className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {p.search ? "No chats match that search." : "Your conversations will appear here. Ask your first question to start."}
            </p>
          ) : (
            <div className="space-y-0.5">
              {p.conversations.map((c) => (
                <ConversationRow key={c.id} c={c} active={c.id === p.activeId}
                  onSelect={() => { p.onSelect(c.id); p.onClose(); }}
                  onRename={(t) => p.onRename(c.id, t)} onDelete={() => p.onDelete(c.id)} />
              ))}
            </div>
          )}

          <p className="mt-6 px-2 pb-1.5 text-[12px] font-medium text-muted">Finance mode</p>
          <div className="space-y-0.5 pb-4" role="radiogroup" aria-label="Finance mode">
            {MODES.map((m) => {
              const Icon = MODE_ICONS[m.id];
              const active = p.mode === m.id;
              return (
                <button key={m.id} type="button" role="radio" aria-checked={active} onClick={() => p.onMode(m.id)} title={m.hint}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors ${active ? "bg-surface text-paper" : "text-paper/75 hover:bg-surface/60 hover:text-paper"}`}>
                  <Icon className={`h-4 w-4 ${active ? "text-accent" : "text-muted"}`} aria-hidden />
                  {m.label}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="flex items-center gap-3 border-t border-line px-4 py-3">
          <div aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-surface text-sm font-semibold text-paper">
            {(p.displayName || "G").slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-paper">{p.displayName || "Guest"}</p>
            <p className="text-[12px] text-muted">Local profile</p>
          </div>
          <button type="button" onClick={p.onSettings} aria-label="Settings" className="rounded-md p-2 text-muted transition-colors hover:bg-surface hover:text-paper">
            <Settings className="h-[18px] w-[18px]" />
          </button>
        </div>
      </aside>
    </>
  );
}
