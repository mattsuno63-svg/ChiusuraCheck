"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { formatEuro } from "@/lib/cashMath";

type ChiusuraAgg = {
  data: string;
  scontr_cash: number;
  scontr_totale: number | null;
  fondo_cassa: number;
};

type EntrataAgg = {
  data: string;
  importo_lordo: number;
  imponibile: number;
  iva_debito: number;
};

type UscitaAgg = {
  data_mov: string;
  importo: number;
};

type ChartPoint = {
  date: string;
  value: number;
};

export default function DashboardPage() {
  const [chiusure, setChiusure] = useState<ChiusuraAgg[]>([]);
  const [entrate, setEntrate] = useState<EntrataAgg[]>([]);
  const [uscite, setUscite] = useState<UscitaAgg[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void loadData();
  }, []);

  async function loadData() {
    const supabase = getSupabaseClient();
    setLoading(true);

    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), 1)
      .toISOString()
      .slice(0, 10);
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0)
      .toISOString()
      .slice(0, 10);

    const [cRes, eRes, uRes] = await Promise.all([
      supabase
        .from("chiusure")
        .select("data,scontr_cash,scontr_totale,fondo_cassa")
        .gte("data", start)
        .lte("data", end),
      supabase
        .from("entrate_extra")
        .select("data,importo_lordo,imponibile,iva_debito")
        .gte("data", start)
        .lte("data", end),
      supabase
        .from("uscite")
        .select("data_mov,importo")
        .gte("data_mov", start)
        .lte("data_mov", end)
    ]);

    if (!cRes.error && cRes.data) {
      setChiusure(cRes.data as ChiusuraAgg[]);
    }
    if (!eRes.error && eRes.data) {
      setEntrate(eRes.data as EntrataAgg[]);
    }
    if (!uRes.error && uRes.data) {
      setUscite(uRes.data as UscitaAgg[]);
    }

    setLoading(false);
  }

  const kpi = useMemo(() => {
    const ricaviScontrini = chiusure.reduce((acc, c) => {
      const base = c.scontr_totale ?? c.scontr_cash ?? 0;
      return acc + base;
    }, 0);
    const ricaviImponibiliExtra = entrate.reduce(
      (acc, e) => acc + (e.imponibile ?? 0),
      0
    );
    const ricaviMese = ricaviScontrini + ricaviImponibiliExtra;

    const ivaDebitoTot = entrate.reduce(
      (acc, e) => acc + (e.iva_debito ?? 0),
      0
    );

    const usciteTot = uscitaSum(uscite);

    const AFFITTO_MENSILE = 350;
    const nettoReale = ricaviMese - usciteTot - AFFITTO_MENSILE;

    const fondoCassaSett = chiusure.reduce(
      (acc, c) => acc + (c.fondo_cassa ?? 0),
      0
    );

    const percDev =
      ricaviScontrini > 0
        ? (fondoCassaSett / ricaviScontrini) * 100
        : 0;

    const cashFlow = ricaviMese - usciteTot;

    return {
      ricaviMese,
      nettoReale,
      ivaDebitoTot,
      fondoCassaSett,
      percDev: Number.isFinite(percDev) ? percDev : 0,
      cashFlow
    };
  }, [chiusure, entrate, uscite]);

  const chartPoints: ChartPoint[] = useMemo(() => {
    if (!chiusure.length) return [];

    const byDay = new Map<string, number>();

    for (const c of chiusure) {
      const key = c.data;
      const current = byDay.get(key) ?? 0;
      const fondo = c.fondo_cassa ?? 0;
      byDay.set(key, current + fondo);
    }

    return Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, value]) => ({ date, value }));
  }, [chiusure]);

  const chartGeometry = useMemo(() => {
    if (!chartPoints.length) {
      return { line: "", area: "" };
    }

    const values = chartPoints.map((p) => p.value);
    const max = Math.max(...values);
    const min = Math.min(...values);
    const range = max - min || 1;
    const pad = range * 0.15;
    const yMin = min - pad;
    const yMax = max + pad;

    const width = 100;
    const height = 40;
    const bottom = height - 3;
    const top = 6;

    const pts = chartPoints.map((p, idx) => {
      const x =
        chartPoints.length === 1
          ? width / 2
          : (idx / (chartPoints.length - 1)) * width;
      const norm = (p.value - yMin) / (yMax - yMin || 1);
      const y = bottom - norm * (bottom - top);
      return { x, y };
    });

    let line = "";
    pts.forEach((pt, idx) => {
      line += `${idx === 0 ? "M" : " L"} ${pt.x.toFixed(2)},${pt.y.toFixed(2)}`;
    });

    let area = `M ${pts[0].x.toFixed(2)},${bottom.toFixed(2)}`;
    pts.forEach((pt) => {
      area += ` L ${pt.x.toFixed(2)},${pt.y.toFixed(2)}`;
    });
    area += ` L ${pts[pts.length - 1].x.toFixed(2)},${bottom.toFixed(2)} Z`;

    return { line: line.trim(), area: area.trim() };
  }, [chartPoints]);

  function uscitaSum(list: UscitaAgg[]): number {
    return list.reduce((acc, u) => acc + (u.importo ?? 0), 0);
  }

  return (
    <div className="flex h-full flex-col gap-4">
      <section className="glass-soft relative overflow-hidden rounded-3xl p-6 sm:p-7 lg:p-8">
        <div className="pointer-events-none absolute -right-24 -top-32 h-48 w-48 rounded-full bg-sky-500/35 blur-3xl" />
        <div className="pointer-events-none absolute -left-16 bottom-0 h-40 w-40 rounded-full bg-indigo-500/35 blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-sky-300/80">
              Panoramica mese corrente
            </p>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {formatEuro(kpi.ricaviMese)}
            </h1>
            <p className="max-w-md text-xs text-slate-300 sm:text-sm">
              Ricavi totali da scontrini e imponibili extra. Netto reale già
              scontato dell&apos;affitto fisso da 350&nbsp;€.
            </p>
            <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span>
                Netto reale: <span className="font-semibold">{formatEuro(kpi.nettoReale)}</span>
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-3 text-xs">
            <div className="flex items-center gap-2 rounded-full bg-slate-900/70 px-3 py-1 text-[10px] font-medium text-slate-200">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
              <span>
                Cash flow operativo:{" "}
                <span className="font-semibold text-sky-200">
                  {formatEuro(kpi.cashFlow)}
                </span>
              </span>
            </div>
            <div className="flex gap-2 rounded-full bg-slate-900/70 p-1">
              <button className="rounded-full bg-slate-800/80 px-3 py-1 text-[10px] font-semibold text-slate-100">
                Mese attuale
              </button>
              <button className="rounded-full px-3 py-1 text-[10px] font-medium text-slate-300 hover:text-white">
                Ultimi 3 mesi
              </button>
            </div>
          </div>
        </div>

        <div className="relative mt-6 h-40 w-full">
          {chartPoints.length === 0 ? (
            <p className="text-xs text-slate-400">
              Nessuna chiusura registrata per il mese corrente. Registra almeno
              una chiusura per vedere l&apos;andamento del fondo cassa.
            </p>
          ) : (
            <svg
              viewBox="0 0 100 40"
              preserveAspectRatio="none"
              className="h-full w-full"
            >
              <defs>
                <linearGradient id="fondoArea" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="rgba(56, 189, 248, 0.38)" />
                  <stop offset="100%" stopColor="rgba(15, 23, 42, 0)" />
                </linearGradient>
              </defs>
              <path
                d={chartGeometry.area}
                fill="url(#fondoArea)"
                opacity={0.95}
              />
              <path
                d={chartGeometry.line}
                className="chart-line"
                fill="none"
                stroke="#38bdf8"
                strokeWidth={1.8}
                strokeLinecap="round"
              />
            </svg>
          )}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div className="kpi-card p-4">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">
              <span>Ricavi mese</span>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">
                lordo
              </span>
            </div>
            <div className="mt-2 text-lg font-semibold text-emerald-200">
              {formatEuro(kpi.ricaviMese)}
            </div>
          </div>

          <div className="kpi-card p-4">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">
              <span>Netto reale</span>
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-200">
                dopo affitto
              </span>
            </div>
            <div className="mt-2 text-lg font-semibold text-amber-200">
              {formatEuro(kpi.nettoReale)}
            </div>
          </div>

          <div className="kpi-card p-4">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">
              <span>IVA debito extra</span>
              <span className="rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] text-orange-200">
                entrate extra
              </span>
            </div>
            <div className="mt-2 text-lg font-semibold text-orange-200">
              {formatEuro(kpi.ivaDebitoTot)}
            </div>
          </div>

          <div className="kpi-card p-4">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">
              <span>Cash flow</span>
              <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] text-rose-200">
                entrate - uscite
              </span>
            </div>
            <div className="mt-2 text-lg font-semibold text-rose-200">
              {formatEuro(kpi.cashFlow)}
            </div>
          </div>

          <div className="kpi-card p-4">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">
              <span>Fondo cassa mese</span>
              <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] text-sky-200">
                Σ giornate
              </span>
            </div>
            <div className="mt-2 text-lg font-semibold text-sky-200">
              {formatEuro(kpi.fondoCassaSett)}
            </div>
          </div>

          <div className="kpi-card p-4">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">
              <span>% deviazione fondo</span>
              <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] text-indigo-100">
                vs scontrini
              </span>
            </div>
            <div className="mt-2 text-lg font-semibold text-indigo-200">
              {kpi.percDev.toFixed(2)}%
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 text-sm">
          <div className="glass-soft rounded-3xl p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between text-xs">
              <div className="font-semibold text-slate-100">
                Azioni suggerite
              </div>
              <span className="rounded-full bg-slate-900/70 px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-slate-400">
                Supabase live
              </span>
            </div>
            <div className="space-y-3 text-xs">
              <Link
                href="/chiusure"
                className="block rounded-2xl border border-slate-700/70 bg-slate-900/60 px-3 py-2.5 hover:border-sky-500/60 hover:bg-slate-900/80"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-100">
                    Completa le chiusure di questa settimana
                  </span>
                  <span className="text-[11px] text-sky-300">2 min</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  Fondo cassa settimanale perfetto ⇒ deviazione media &lt;{" "}
                  1% rispetto agli scontrini.
                </p>
              </Link>

              <Link
                href="/entrate"
                className="block rounded-2xl border border-slate-700/70 bg-slate-900/60 px-3 py-2.5 hover:border-emerald-500/60 hover:bg-slate-900/80"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-100">
                    Registra le entrate extra con IVA
                  </span>
                  <span className="text-[11px] text-emerald-300">IVA</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  Popola imponibile e IVA debito per arrivare al report
                  mensile pronto per il commercialista.
                </p>
              </Link>

              <Link
                href="/uscite"
                className="block rounded-2xl border border-slate-700/70 bg-slate-900/60 px-3 py-2.5 hover:border-rose-500/60 hover:bg-slate-900/80"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-100">
                    Controlla assegni e scadenze
                  </span>
                  <span className="text-[11px] text-rose-300">scadenze</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  Evita sorprese di cassa tenendo d&apos;occhio le uscite a 30/60/90
                  giorni.
                </p>
              </Link>
            </div>
          </div>

          <div className="glass-soft rounded-3xl p-4 sm:p-5">
            <div className="mb-2 flex items-center justify-between text-xs">
              <div className="font-semibold text-slate-100">Insight rapido</div>
              <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-100">
                Fondo cassa
              </span>
            </div>
            <p className="text-xs text-slate-300">
              <span className="font-semibold text-sky-200">
                Se il fondo cassa cumulato supera ±100&nbsp;€
              </span>{" "}
              nel mese corrente, approfondisci le differenze giornaliere
              partendo dalla vista <span className="font-semibold">Report</span>{" "}
              in modalità settimanale.
            </p>
          </div>

          {loading && (
            <p className="text-[11px] text-slate-400">Caricamento KPI...</p>
          )}
        </div>
      </section>
    </div>
  );
}

