
import type { Metadata } from "next";
import "./globals.css";
import Link from "next/link";
import { Inter } from "next/font/google";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter"
});

export const metadata: Metadata = {
  title: "Calcolatore Guadagni Pro",
  description: "Chiusure cassa, rollup e dashboard per negozio fisico"
};

const navItems: { href: string; label: string }[] = [
  { href: "/", label: "Dashboard" },
  { href: "/chiusure", label: "Chiusure" },
  { href: "/entrate", label: "Entrate extra" },
  { href: "/uscite", label: "Uscite" },
  { href: "/report", label: "Report" }
];

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="it" className={inter.variable}>
      <body className="min-h-screen text-slate-100 antialiased">
        <div className="fixed inset-0 -z-10 overflow-hidden">
          <div className="pointer-events-none absolute -top-32 -left-24 h-80 w-80 rounded-full bg-accent/40 blur-3xl" />
          <div className="pointer-events-none absolute top-1/2 -right-40 h-96 w-96 rounded-full bg-sky-500/40 blur-3xl" />
          <div className="pointer-events-none absolute bottom-0 left-1/4 h-80 w-[28rem] rounded-full bg-indigo-500/30 blur-3xl" />
        </div>

        <div className="relative flex min-h-screen flex-col">
          <header className="glass mx-auto mt-4 flex w-full max-w-6xl items-center justify-between rounded-2xl px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-tr from-sky-400 via-emerald-300 to-amber-300 text-sm font-extrabold text-slate-950 shadow-[0_0_30px_rgba(56,189,248,0.7)]">
                €
              </div>
              <div className="leading-tight">
                <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">
                  Calcolatore Guadagni
                </div>
                <div className="text-sm font-semibold">
                  <span className="text-slate-50">Pro</span>{" "}
                  <span className="text-sky-300">Dashboard</span>
                </div>
              </div>
            </div>

            <nav className="hidden gap-2 text-xs font-medium sm:flex">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="glass-pill px-3 py-1.5 text-slate-100/80 hover:text-white"
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="ml-4 flex items-center gap-3">
              <div className="hidden text-[10px] text-slate-400 sm:flex sm:flex-col sm:items-end">
                <span className="uppercase tracking-[0.18em]">Fondo cassa</span>
                <span className="font-semibold text-slate-200">
                  monitor live
                </span>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-full border border-sky-400/60 bg-slate-900/80 text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-300 shadow-[0_0_18px_rgba(56,189,248,0.8)]">
                v0.1
              </div>
            </div>
          </header>

          <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-4">
            {children}
          </main>

          <footer className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 pb-4 text-[11px] text-slate-500">
            <span>Supabase · Vercel · Export CSV/JSON pronti per il commercialista</span>
            <span>Calcolatore Guadagni Pro · MVP</span>
          </footer>
        </div>
      </body>
    </html>
  );
}
