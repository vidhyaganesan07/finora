// First screen of a new chat. The large Anton headline is the one bold moment in the UI.
import { PiggyBank, Scale, Sigma, TrendingUp } from "lucide-react";

const SUGGESTIONS = [
  { text: "How do I start saving money?", icon: PiggyBank },
  { text: "Explain stock market investing.", icon: TrendingUp },
  { text: "What is the difference between trading and investing?", icon: Scale },
  { text: "How does compound interest work?", icon: Sigma },
] as const;

export default function WelcomeScreen({ onPick, llmReady }: { onPick: (text: string) => void; llmReady: boolean | null }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-1 py-10">
      <h1 className="font-display text-[clamp(3rem,9vw,6.5rem)] uppercase leading-[0.92] tracking-[0.005em] text-paper">
        Welcome to<br />FINORA<span className="text-accent">.</span>
      </h1>
      <p className="mt-6 max-w-xl text-lg font-medium text-paper">
        Understand money. Explore opportunities. Make informed decisions.
      </p>
      <p className="mt-2 max-w-xl text-[15px] text-muted">
        Ask me anything about personal finance, saving, investing, trading, or the financial markets.
      </p>

      {llmReady === false && (
        <p role="alert" className="mt-6 max-w-xl rounded-lg border border-accent/40 bg-accent/[0.06] px-4 py-3 text-sm text-paper">
          The AI model isn't connected yet. Add <code className="rounded bg-surface px-1">LLM_API_KEY</code> to{" "}
          <code className="rounded bg-surface px-1">backend/.env</code> and restart the backend.
        </p>
      )}

      <div className="mt-10 grid gap-2.5 sm:grid-cols-2">
        {SUGGESTIONS.map(({ text, icon: Icon }) => (
          <button key={text} type="button" onClick={() => onPick(text)}
            className="group flex items-start gap-3 rounded-xl border border-line bg-card px-4 py-3.5 text-left text-[14.5px] text-paper/90 transition-colors hover:border-lineStrong hover:bg-surface">
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-accent" aria-hidden />
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
