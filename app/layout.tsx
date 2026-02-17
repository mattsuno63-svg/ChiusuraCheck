import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Calcolatore Guadagni Pro",
  description: "Chiusure cassa, rollup e dashboard per negozio fisico"
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="it">
      <body className="min-h-screen flex flex-col bg-gradient-to-br from-slate-950 via-slate-900 to-black">
        <div className="flex-1 flex flex-col max-w-6xl mx-auto w-full px-4 py-4 gap-4">
          <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border border-slate-800/80 bg-slate-900/70 rounded-2xl px-4 py-3 shadow-lg shadow-black/60">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-indigo-500 via-emerald-400 to-amber-400 flex items-center justify-center font-extrabold text-slate-950">
                €
              </div>
              <div className="leading-tight">
                <div className="font-semibold tracking-wide text-sm">
                  Calcolatore Guadagni Pro
                </div>
                <div className="text-[11px] text-slate-400">
                  Fondo cassa perfetto, multi-dispositivo (Supabase)
                </div>
              </div>
            </div>
          </header>
          <main className="flex-1 flex flex-col gap-4">{children}</main>
          <footer className="text-[11px] text-slate-500 py-2 flex justify-between">
            <span>Hosted on Vercel · Data by Supabase</span>
            <span>v0.1 MVP</span>
          </footer>
        </div>
      </body>
    </html>
  );
}

