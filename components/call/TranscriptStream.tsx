"use client";
import { useEffect, useRef } from "react";

export type Line =
  | { kind: "agent"; text: string; name: string; color: string; interrupted?: boolean }
  | { kind: "user"; text: string }
  | { kind: "tool"; text: string; ok: boolean }
  | { kind: "system"; text: string };

export function TranscriptStream({ lines, emptyHint }: { lines: Line[]; emptyHint: string }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [lines]);
  return (
    <div aria-live="polite" aria-label="Live transcript" className="space-y-3 text-sm">
      {lines.length === 0 && <p className="text-muted">{emptyHint}</p>}
      {lines.map((l, i) => {
        if (l.kind === "agent") return (
          <div key={i} className="max-w-[90%]">
            <div className="text-xs font-medium" style={{ color: l.color }}>{l.name}</div>
            <div className="mt-0.5 rounded-2xl rounded-tl-sm bg-slate-100 px-3 py-2 whitespace-pre-wrap">
              {l.text || <span className="text-muted">…</span>}
              {l.interrupted && <span className="ml-1 text-xs text-muted">(interrupted)</span>}
            </div>
          </div>
        );
        if (l.kind === "user") return (
          <div key={i} className="ml-auto max-w-[90%] w-fit">
            <div className="text-xs font-medium text-right text-muted">You</div>
            <div className="mt-0.5 rounded-2xl rounded-tr-sm bg-navy text-white px-3 py-2 whitespace-pre-wrap">{l.text}</div>
          </div>
        );
        if (l.kind === "tool") return (
          <div key={i} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${l.ok ? "border-green-200 bg-green-50 text-ok" : "border-amber-200 bg-amber-50 text-warn"}`}>
            <span aria-hidden>{l.ok ? "✔" : "▲"}</span>{l.text}
          </div>
        );
        return <div key={i} className="text-xs text-muted italic">System: {l.text}</div>;
      })}
      <div ref={end} />
    </div>
  );
}
