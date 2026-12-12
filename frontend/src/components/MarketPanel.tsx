// Quote + price-history lookup and FX rates via GET /api/market.
// Shows the provider, last-updated time, and an honest message when data is unavailable.
import { useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../lib/api";
import type { FxCard, Health, HistoryData, QuoteCard } from "../lib/types";
import { formatNumber, prefersReducedMotion } from "../lib/format";
import LiveDataCards from "./LiveDataCards";
import Modal from "./Modal";

const input = "rounded-lg border border-line bg-surface px-3 py-2 text-sm text-paper placeholder:text-muted focus:border-lineStrong focus:outline-none";

export default function MarketPanel({ health, onClose }: { health: Health | null; onClose: () => void }) {
  const [symbol, setSymbol] = useState("RELIANCE.BSE");
  const [quote, setQuote] = useState<QuoteCard | null>(null);
  const [history, setHistory] = useState<HistoryData | null>(null);
  const [fx, setFx] = useState<FxCard | null>(null);
  const [pair, setPair] = useState({ from: "USD", to: "INR" });
  const [loading, setLoading] = useState<"quote" | "fx" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const configured = health?.market.configured;

  const lookup = async () => {
    setLoading("quote");
    setError(null);
    setQuote(null);
    setHistory(null);
    try {
      const [q, h] = await Promise.all([api.quote(symbol), api.history(symbol, 60)]);
      setQuote(q);
      setHistory(h);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(null);
    }
  };

  const lookupFx = async () => {
    setLoading("fx");
    setError(null);
    try {
      setFx(await api.fx(pair.from, pair.to));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(null);
    }
  };

  return (
    <Modal title="Markets" onClose={onClose} wide>
      {configured === false && (
        <p className="mb-4 rounded-lg border border-line bg-surface/60 px-3 py-2.5 text-sm text-muted">
          Live market data is not configured on this server, so lookups will report it as unavailable. Set{" "}
          <code>MARKET_PROVIDER=alphavantage</code> and <code>MARKET_API_KEY</code> in <code>backend/.env</code>.
        </p>
      )}

      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void lookup(); }}>
        <label className="sr-only" htmlFor="sym">Stock symbol</label>
        <input id="sym" className={`${input} min-w-0 flex-1`} value={symbol} maxLength={24}
          onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder="Symbol, e.g. TCS.BSE or AAPL" />
        <button type="submit" disabled={!symbol.trim() || loading !== null}
          className="rounded-lg bg-paper px-4 py-2 text-sm font-semibold text-ink hover:bg-white disabled:opacity-50">
          {loading === "quote" ? "Loading..." : "Get quote"}
        </button>
      </form>
      <p className="mt-1.5 text-[12px] text-muted">Indian stocks use the exchange suffix, e.g. INFY.BSE. Tip: write a symbol like this in chat and FINORA will fetch it as verified data.</p>

      {loading === "quote" && <div className="mt-4 space-y-2"><div className="h-16 skeleton" /><div className="h-48 skeleton" /></div>}
      {error && <p role="alert" className="mt-4 rounded-lg border border-accent/40 bg-accent/[0.06] px-3 py-2.5 text-sm text-paper">{error}</p>}

      {quote && <div className="mt-4"><LiveDataCards cards={[quote]} /></div>}
      {history && history.points.length > 1 && (
        <figure className="mt-2 rounded-xl border border-line bg-surface/40 p-3">
          <figcaption className="mb-2 text-[13px] text-muted">{history.symbol} daily close, last {history.points.length} sessions (historical data)</figcaption>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history.points} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="rgba(243,241,234,0.07)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: "#807f78", fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={40} />
                <YAxis domain={["auto", "auto"]} tick={{ fill: "#807f78", fontSize: 11 }} tickLine={false} axisLine={false} width={60}
                  tickFormatter={(v: number) => formatNumber(v, 0)} />
                <Tooltip contentStyle={{ background: "#17171b", border: "1px solid rgba(243,241,234,0.12)", borderRadius: 8, fontSize: 13 }} />
                <Area dataKey="close" type="monotone" stroke="#ff3b1d" fill="#ff3b1d" fillOpacity={0.1} strokeWidth={2}
                  isAnimationActive={!prefersReducedMotion()} animationDuration={900} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-[12px] text-muted">Source {history.source.name}, last refreshed {history.last_updated}</p>
        </figure>
      )}

      <div className="mt-6 border-t border-line pt-5">
        <p className="mb-2 text-sm font-medium text-paper">Exchange rate</p>
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void lookupFx(); }}>
          <input aria-label="From currency" className={`${input} w-24`} value={pair.from} maxLength={3}
            onChange={(e) => setPair({ ...pair, from: e.target.value.toUpperCase() })} />
          <span className="text-muted">to</span>
          <input aria-label="To currency" className={`${input} w-24`} value={pair.to} maxLength={3}
            onChange={(e) => setPair({ ...pair, to: e.target.value.toUpperCase() })} />
          <button type="submit" disabled={loading !== null} className="rounded-lg border border-lineStrong px-4 py-2 text-sm text-paper hover:bg-surface disabled:opacity-50">
            {loading === "fx" ? "Loading..." : "Get rate"}
          </button>
        </form>
        {fx && <div className="mt-3"><LiveDataCards cards={[fx]} /></div>}
      </div>
    </Modal>
  );
}
