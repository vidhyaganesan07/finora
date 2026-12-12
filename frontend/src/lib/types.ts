export type Mode =
  | "personal_finance"
  | "saving"
  | "investing"
  | "trading"
  | "market_research"
  | "education";

export interface Conversation {
  id: string;
  title: string;
  mode: Mode;
  created_at: string;
  updated_at: string;
}

export interface QuoteCard {
  kind: "quote";
  symbol: string;
  price: number | null;
  change: number | null;
  change_percent: number | null;
  open?: number | null;
  high?: number | null;
  low?: number | null;
  previous_close?: number | null;
  currency?: string | null;
  last_updated: string;
  fetched_at: string;
  note?: string;
  source: { name: string; url: string };
}

export interface FxCard {
  kind: "fx";
  from: string;
  to: string;
  rate: number | null;
  last_updated: string;
  fetched_at: string;
  source: { name: string; url: string };
}

export interface UnavailableCard {
  kind: "unavailable";
  symbol: string;
  reason: string;
}

export type LiveCard = QuoteCard | FxCard | UnavailableCard;

export interface HistoryData {
  kind: "history";
  symbol: string;
  points: { date: string; close: number | null }[];
  last_updated: string;
  fetched_at: string;
  source: { name: string; url: string };
}

export interface MessageMeta {
  mode?: Mode;
  provider?: string;
  model?: string;
  live_data?: LiveCard[];
  status?: "complete" | "stopped" | "error";
  error?: string;
  redacted?: string[];
}

export interface Message {
  id: number | string; // string ids are local, not yet saved
  role: "user" | "assistant";
  content: string;
  meta: MessageMeta;
  feedback: "up" | "down" | null;
  created_at: string;
}

export interface Preferences {
  display_name: string;
  country: string;
  currency: string;
  default_mode: Mode;
}

export interface Health {
  status: string;
  database: string;
  llm: { configured: boolean; provider: string; model: string | null };
  market: { configured: boolean; provider: string };
}

export const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "personal_finance", label: "Personal Finance", hint: "Budgets, expenses, debt, planning" },
  { id: "saving", label: "Saving", hint: "Emergency funds, deposits, compounding" },
  { id: "investing", label: "Investing", hint: "Stocks, ETFs, mutual funds, bonds" },
  { id: "trading", label: "Trading", hint: "Technical analysis, position sizing" },
  { id: "market_research", label: "Market Analysis", hint: "Fundamentals, indicators, news" },
  { id: "education", label: "Financial Education", hint: "Any concept, from first principles" },
];

export const modeLabel = (m: Mode | undefined) => MODES.find((x) => x.id === m)?.label ?? "Financial Education";
