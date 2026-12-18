export function DemoBadge({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 ${className}`}>
      <span aria-hidden>●</span> Demo — fictional bank, synthetic data
    </span>
  );
}
