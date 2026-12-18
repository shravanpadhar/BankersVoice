"use client";
export function CallTimer({ seconds, max }: { seconds: number; max: number }) {
  const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const warn = seconds >= max - 15;
  return (
    <div className={`font-mono text-sm ${warn ? "text-danger" : "text-muted"}`} aria-live="off">
      {mm(seconds)} / {mm(max)}
    </div>
  );
}
