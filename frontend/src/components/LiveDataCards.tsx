// Verified market data fetched by the server for this answer, with source + last-updated time.
import { CircleSlash, ExternalLink } from "lucide-react";
import type { LiveCard } from "../lib/types";
import { formatMoney, formatNumber } from "../lib/format";

export default function LiveDataCards({ cards }: { cards: LiveCard[] }) {
  if (!cards?.length) return null;
  return (
    <div className="mb-3 grid gap-2 sm:grid-cols-2">
      {cards.map((c, i) => {
        if (c.kind === "unavailable") {
          return (
            <div key={i} className="flex gap-2.5 rounded-lg border border-line bg-card px-3 py-2.5 text-sm">
              <CircleSlash className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
              <div>
                <p className="font-medium text-paper">Live data unavailable for {c.symbol}</p>
                <p className="text-muted">{c.reason}</p>
              </div>
            </div>
          );
        }
        const up = c.kind === "quote" && (c.change ?? 0) >= 0;
        return (
          <div key={i} className="rounded-lg border border-line bg-card px-3 py-2.5 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-medium text-paper">{c.kind === "quote" ? c.symbol : `${c.from} / ${c.to}`}</span>
              <span className="text-[11px] text-muted">Verified data</span>
            </div>
            {c.kind === "quote" ? (
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {c.currency ? formatMoney(c.price, c.currency) : formatNumber(c.price)}{" "}
                <span className={`text-sm font-medium ${up ? "text-emerald-400" : "text-accent2"}`}>
                  {up ? "+" : ""}{formatNumber(c.change)} ({formatNumber(c.change_percent)}%)
                </span>
              </p>
            ) : (
              <p className="mt-1 text-lg font-semibold tabular-nums">{formatNumber(c.rate, 4)}</p>
            )}
            <p className="mt-1 text-[12px] text-muted">
              Last updated {c.last_updated} · Source{" "}
              <a href={c.source.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-paper">
                {c.source.name}<ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            </p>
          </div>
        );
      })}
    </div>
  );
}
