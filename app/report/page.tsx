"use client";

import { useEffect, useMemo, useState } from "react";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { formatEuro } from "@/lib/cashMath";

type ChiusuraRow = {
  data: string;
  scontr_cash: number;
  scontr_totale: number | null;
  fondo_cassa: number;
};

type WeeklyRow = {
  week: string;
  from: string;
  to: string;
  totaleFondo: number;
  totaleScontrini: number;
  percDev: number;
};

type MonthlyRow = {
  month: string;
  totaleFondo: number;
  totaleScontrini: number;
  percDev: number;
};

type Mode = "weekly" | "monthly" | "daily";

export default function ReportPage() {
  const [mode, setMode] = useState<Mode>("weekly");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [chiusure, setChiusure] = useState<ChiusuraRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), 1)
      .toISOString()
      .slice(0, 10);
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0)
      .toISOString()
      .slice(0, 10);
    setFrom(start);
    setTo(end);
  }, []);

  useEffect(() => {
    if (from && to) {
      void load();
    }
  }, [from, to]);

  async function load() {
    setLoading(true);
    setError(null);

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("chiusure")
      .select("data,scontr_cash,scontr_totale,fondo_cassa")
      .gte("data", from)
      .lte("data", to)
      .order("data", { ascending: true });

    setLoading(false);

    if (error) {
      console.error(error);
      setError("Errore nel caricamento del report.");
      return;
    }

    setChiusure((data ?? []) as ChiusuraRow[]);
  }

  function getIsoWeek(dateStr: string): { year: number; week: number } {
    const d = new Date(dateStr + "T00:00:00");
    // ISO week algorithm
    const target = new Date(d.valueOf());
    const dayNr = (d.getUTCDay() + 6) % 7;
    target.setUTCDate(target.getUTCDate() - dayNr + 3);
    const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
    const diff =
      (target.valueOf() - firstThursday.valueOf()) / (7 * 24 * 3600 * 1000);
    const week = 1 + Math.floor(diff);
    return { year: target.getUTCFullYear(), week };
  }

  const weeklyRows: WeeklyRow[] = useMemo(() => {
    const map = new Map<
      string,
      { totaleFondo: number; totaleScontrini: number; dates: string[] }
    >();

    for (const c of chiusure) {
      const { year, week } = getIsoWeek(c.data);
      const key = `${year}-W${String(week).padStart(2, "0")}`;
      const existing =
        map.get(key) ?? { totaleFondo: 0, totaleScontrini: 0, dates: [] };
      existing.totaleFondo += c.fondo_cassa ?? 0;
      const base = c.scontr_totale ?? c.scontr_cash ?? 0;
      existing.totaleScontrini += base;
      existing.dates.push(c.data);
      map.set(key, existing);
    }

    const result: WeeklyRow[] = [];
    for (const [week, agg] of map.entries()) {
      const sorted = agg.dates.sort();
      const percDev =
        agg.totaleScontrini > 0
          ? (agg.totaleFondo / agg.totaleScontrini) * 100
          : 0;
      result.push({
        week,
        from: sorted[0],
        to: sorted[sorted.length - 1],
        totaleFondo: agg.totaleFondo,
        totaleScontrini: agg.totaleScontrini,
        percDev
      });
    }

    return result.sort((a, b) => a.week.localeCompare(b.week));
  }, [chiusure]);

  const monthlyRows: MonthlyRow[] = useMemo(() => {
    const map = new Map<
      string,
      { totaleFondo: number; totaleScontrini: number }
    >();

    for (const c of chiusure) {
      const key = c.data.slice(0, 7); // YYYY-MM
      const existing =
        map.get(key) ?? { totaleFondo: 0, totaleScontrini: 0 };
      existing.totaleFondo += c.fondo_cassa ?? 0;
      const base = c.scontr_totale ?? c.scontr_cash ?? 0;
      existing.totaleScontrini += base;
      map.set(key, existing);
    }

    const result: MonthlyRow[] = [];
    for (const [month, agg] of map.entries()) {
      const percDev =
        agg.totaleScontrini > 0
          ? (agg.totaleFondo / agg.totaleScontrini) * 100
          : 0;
      result.push({
        month,
        totaleFondo: agg.totaleFondo,
        totaleScontrini: agg.totaleScontrini,
        percDev
      });
    }

    return result.sort((a, b) => a.month.localeCompare(b.month));
  }, [chiusure]);

  function handleExportCsv() {
    let rows: string[] = [];
    if (mode === "weekly") {
      rows.push("week,from,to,totaleFondo,totaleScontrini,percDev");
      weeklyRows.forEach((r) => {
        rows.push(
          [
            r.week,
            r.from,
            r.to,
            r.totaleFondo.toFixed(2),
            r.totaleScontrini.toFixed(2),
            r.percDev.toFixed(2)
          ].join(",")
        );
      });
    } else if (mode === "monthly") {
      rows.push("month,totaleFondo,totaleScontrini,percDev");
      monthlyRows.forEach((r) => {
        rows.push(
          [
            r.month,
            r.totaleFondo.toFixed(2),
            r.totaleScontrini.toFixed(2),
            r.percDev.toFixed(2)
          ].join(",")
        );
      });
    } else {
      rows.push("data,scontr_totale,fondo_cassa");
      chiusure.forEach((c) => {
        rows.push(
          [
            c.data,
            (c.scontr_totale ?? c.scontr_cash ?? 0).toFixed(2),
            (c.fondo_cassa ?? 0).toFixed(2)
          ].join(",")
        );
      });
    }

    const csv = rows.join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `report_fondocassa_${mode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleBackupJson() {
    const payload = {
      from,
      to,
      chiusure
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `backup_fondocassa_${from}_${to}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-4 text-sm flex flex-col gap-3 h-full">
      <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 text-xs">
        <div>
          <h1 className="text-base font-semibold mb-1">
            Report Fondo Cassa & Rollup
          </h1>
          <p className="text-slate-300">
            Rollup settimanali/mensili calcolati da Supabase. Alert se la
            deviazione supera il 5% o il totale fondo settimanale supera ±100€.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 items-end">
          <div className="flex flex-col gap-1">
            <span className="text-slate-300">Da</span>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
            />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-slate-300">A</span>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
            />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-slate-300">Vista</span>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as Mode)}
              className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
            >
              <option value="weekly">Settimanale</option>
              <option value="monthly">Mensile</option>
              <option value="daily">Giornaliera</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded-full bg-sky-600 hover:bg-sky-500 text-xs font-medium"
          >
            Esporta CSV
          </button>
          <button
            type="button"
            onClick={handleBackupJson}
            className="px-3 py-1.5 rounded-full bg-slate-700 hover:bg-slate-600 text-xs font-medium"
          >
            Backup JSON settimana
          </button>
        </div>
      </header>

      {loading && (
        <p className="text-xs text-slate-400">Caricamento report...</p>
      )}
      {error && (
        <p className="text-xs text-red-400" aria-live="polite">
          {error}
        </p>
      )}

      <section className="flex-1 overflow-auto rounded-2xl border border-slate-800 bg-slate-950/80 text-xs">
        {mode === "weekly" && (
          <table className="min-w-full text-[11px]">
            <thead className="bg-slate-900/90 sticky top-0 z-10">
              <tr>
                <th className="px-2 py-1 text-left font-medium text-slate-300">
                  Settimana
                </th>
                <th className="px-2 py-1 text-left font-medium text-slate-300">
                  Periodo
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  Σ FondoCassa
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  Σ Scontrini
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  % Deviazione
                </th>
              </tr>
            </thead>
            <tbody>
              {weeklyRows.map((r) => {
                const over100 = Math.abs(r.totaleFondo) > 100;
                const over5perc = Math.abs(r.percDev) > 5;
                const rowAlert =
                  over100 || over5perc
                    ? "bg-red-900/40 text-red-100"
                    : "";
                return (
                  <tr
                    key={r.week}
                    className={`odd:bg-slate-900/80 even:bg-slate-900/60 ${rowAlert}`}
                  >
                    <td className="px-2 py-1 text-left">{r.week}</td>
                    <td className="px-2 py-1 text-left">
                      {r.from} → {r.to}
                    </td>
                    <td className="px-2 py-1 text-right">
                      {formatEuro(r.totaleFondo)}
                    </td>
                    <td className="px-2 py-1 text-right">
                      {formatEuro(r.totaleScontrini)}
                    </td>
                    <td className="px-2 py-1 text-right">
                      {r.percDev.toFixed(2)}%
                    </td>
                  </tr>
                );
              })}
              {weeklyRows.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-2 py-3 text-center text-slate-400"
                  >
                    Nessun dato nel periodo selezionato.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}

        {mode === "monthly" && (
          <table className="min-w-full text-[11px]">
            <thead className="bg-slate-900/90 sticky top-0 z-10">
              <tr>
                <th className="px-2 py-1 text-left font-medium text-slate-300">
                  Mese
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  Σ FondoCassa
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  Σ Scontrini
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  % Deviazione
                </th>
              </tr>
            </thead>
            <tbody>
              {monthlyRows.map((r) => {
                const over5perc = Math.abs(r.percDev) > 5;
                const rowAlert = over5perc ? "bg-red-900/40 text-red-100" : "";
                return (
                  <tr
                    key={r.month}
                    className={`odd:bg-slate-900/80 even:bg-slate-900/60 ${rowAlert}`}
                  >
                    <td className="px-2 py-1 text-left">{r.month}</td>
                    <td className="px-2 py-1 text-right">
                      {formatEuro(r.totaleFondo)}
                    </td>
                    <td className="px-2 py-1 text-right">
                      {formatEuro(r.totaleScontrini)}
                    </td>
                    <td className="px-2 py-1 text-right">
                      {r.percDev.toFixed(2)}%
                    </td>
                  </tr>
                );
              })}
              {monthlyRows.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-2 py-3 text-center text-slate-400"
                  >
                    Nessun dato nel periodo selezionato.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}

        {mode === "daily" && (
          <table className="min-w-full text-[11px]">
            <thead className="bg-slate-900/90 sticky top-0 z-10">
              <tr>
                <th className="px-2 py-1 text-left font-medium text-slate-300">
                  Data
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  ScontrTot
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  FondoCassa
                </th>
              </tr>
            </thead>
            <tbody>
              {chiusure.map((c) => (
                <tr
                  key={c.data + c.scontr_cash}
                  className="odd:bg-slate-900/80 even:bg-slate-900/60"
                >
                  <td className="px-2 py-1 text-left">{c.data}</td>
                  <td className="px-2 py-1 text-right">
                    {formatEuro(c.scontr_totale ?? c.scontr_cash ?? 0)}
                  </td>
                  <td className="px-2 py-1 text-right">
                    {formatEuro(c.fondo_cassa ?? 0)}
                  </td>
                </tr>
              ))}
              {chiusure.length === 0 && (
                <tr>
                  <td
                    colSpan={3}
                    className="px-2 py-3 text-center text-slate-400"
                  >
                    Nessun dato nel periodo selezionato.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

