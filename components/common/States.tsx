import Link from "next/link";

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-slate-200/70 ${className}`} />;
}

export function EmptyState({ title, body, cta }: { title: string; body?: string; cta?: { href: string; label: string } }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-white p-10 text-center">
      <p className="font-medium">{title}</p>
      {body && <p className="mt-1 text-sm text-muted">{body}</p>}
      {cta && <Link href={cta.href} className="mt-4 inline-flex rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white">{cta.label}</Link>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
      <p className="font-medium">⚠ {message}</p>
      {onRetry && <button onClick={onRetry} className="mt-3 rounded-md border border-red-300 bg-white px-3 py-1.5">Retry</button>}
    </div>
  );
}
