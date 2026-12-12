export default function TypingIndicator() {
  return (
    <div className="flex items-center gap-2 py-2 text-sm text-muted" role="status" aria-live="polite">
      <span className="flex gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-1.5 w-1.5 animate-dot rounded-full bg-accent" style={{ animationDelay: `${i * 160}ms` }} />
        ))}
      </span>
      FINORA is thinking
    </div>
  );
}
