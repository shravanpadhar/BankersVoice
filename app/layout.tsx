import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { DemoBadge } from "@/components/common/DemoBadge";
import { NavLinks } from "@/components/common/NavLinks";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "BankersVoice — One bank, four native voices",
  description: "AI phone agents for reminders, collections, feedback and loan closure, with an analyst dashboard that measures every call. Fictional bank, synthetic data.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body className="min-h-screen flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:m-2 focus:p-2 focus:bg-white">Skip to content</a>
        <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
          <div className="mx-auto max-w-7xl px-4 h-14 flex items-center gap-4">
            <Link href="/" className="font-semibold text-navy tracking-tight flex items-center gap-2">
              <span aria-hidden className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-navy text-white text-sm">BV</span>
              BankersVoice
            </Link>
            <NavLinks />
            <div className="ml-auto"><DemoBadge /></div>
          </div>
        </header>
        <main id="main" className="flex-1">{children}</main>
        <footer className="border-t border-line bg-white">
          <div className="mx-auto max-w-7xl px-4 py-6 text-sm text-muted flex flex-wrap gap-x-6 gap-y-2">
            <span>Nova Demo Bank is fictional. All customers are synthetic. Never share real OTPs, PINs or card numbers.</span>
            <a className="underline" href="https://github.com/shravanpadhar/BankersVoice">GitHub</a>
            <Link className="underline" href="/architecture">Architecture</Link>
            <Link className="underline" href="/evals">Evals</Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
