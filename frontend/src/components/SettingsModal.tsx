import { useState } from "react";
import type { Health, Preferences } from "../lib/types";
import { MODES } from "../lib/types";
import Modal from "./Modal";

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD", "CAD", "JPY"];

const field = "mt-1.5 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-paper focus:border-lineStrong focus:outline-none";

export default function SettingsModal({ prefs, health, onSave, onClose }: {
  prefs: Preferences; health: Health | null; onSave: (p: Preferences) => Promise<void>; onClose: () => void;
}) {
  const [draft, setDraft] = useState(prefs);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(draft);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Settings" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="block text-sm text-paper/90">
          Display name
          <input className={field} value={draft.display_name} maxLength={60} required
            onChange={(e) => setDraft({ ...draft, display_name: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm text-paper/90">
            Country
            <input className={field} value={draft.country} maxLength={60} required
              onChange={(e) => setDraft({ ...draft, country: e.target.value })} />
          </label>
          <label className="block text-sm text-paper/90">
            Currency
            <select className={field} value={draft.currency} onChange={(e) => setDraft({ ...draft, currency: e.target.value })}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <label className="block text-sm text-paper/90">
          Default mode for new chats
          <select className={field} value={draft.default_mode}
            onChange={(e) => setDraft({ ...draft, default_mode: e.target.value as Preferences["default_mode"] })}>
            {MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </label>

        <div className="rounded-lg border border-line bg-surface/50 px-3 py-3 text-[13px] text-muted">
          <p className="mb-1 font-medium text-paper/90">Server connections</p>
          <p>AI model: {health?.llm.configured ? `${health.llm.provider} (${health.llm.model})` : "not configured"}</p>
          <p>Market data: {health?.market.configured ? health.market.provider : "not configured — live prices unavailable"}</p>
          <p className="mt-1.5">API keys are set in <code>backend/.env</code> on the server and are never sent to this browser.</p>
        </div>

        {error && <p role="alert" className="text-sm text-accent2">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-muted hover:text-paper">Cancel</button>
          <button type="submit" disabled={saving} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-ink hover:bg-accent2 disabled:opacity-60">
            {saving ? "Saving..." : "Save settings"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
