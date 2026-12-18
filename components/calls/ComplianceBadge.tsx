export function ComplianceBadge({ hard, soft }: { hard: number; soft: number }) {
  if (!hard && !soft) return <span className="inline-flex items-center gap-1 text-xs text-ok"><span aria-hidden>✔</span> Clean</span>;
  return (
    <span className="inline-flex items-center gap-2 text-xs">
      {hard > 0 && <span className="rounded bg-red-50 px-1.5 py-0.5 font-medium text-danger">✖ {hard} hard</span>}
      {soft > 0 && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-warn">▲ {soft} soft</span>}
    </span>
  );
}
