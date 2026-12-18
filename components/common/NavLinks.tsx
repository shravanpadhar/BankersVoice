"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/try", "Try a call"], ["/dashboard", "Dashboard"], ["/calls", "Calls"],
  ["/personas", "Personas"], ["/evals", "Evals"], ["/architecture", "Architecture"],
] as const;

export function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="hidden md:flex items-center gap-1 text-sm">
      {LINKS.map(([href, label]) => {
        const active = path === href || path.startsWith(href + "/");
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 ${active ? "bg-slate-100 text-ink font-medium" : "text-muted hover:text-ink hover:bg-slate-50"}`}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
