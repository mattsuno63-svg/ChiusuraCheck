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
      percDev,
      cashFlow
    };
  }, [chiusure, entrate, uscite]);

  function uscitaSum(list: UscitaAgg[]): number {
    return list.reduce((acc, u) => acc + (u.importo ?? 0), 0);
  }

  return (
    <div className="grid md:grid-cols-[1.2fr_minmax(0,1.8fr)] gap-4 h-full">
      <aside className="space-y-3 border border-slate-800/80 bg-slate-900/70 rounded-2xl p-3">
        <div className="text-xs font-semibold text-slate-300 mb-1">
          Sezioni
        </div>
        <nav className="flex flex-col gap-1 text-sm">
          <Link
            href="/chiusure"
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-50"
          >
            Chiusure giornaliere
          </Link>
          <Link
            href="/entrate"
            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200"
          >
            Entrate extra (IVA)
          </Link>
          <Link
            href="/uscite"
            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200"
          >
            Uscite & scadenze
          </Link>
          <Link
            href="/report"
            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200"
          >
            Report Fondo Cassa
          </Link>
        </nav>
      </aside>
      <section className="space-y-3 overflow-y-auto pb-4">
        <h1 className="text-lg font-semibold tracking-tight">
          Dashboard mensile
        </h1>
        <p className="text-sm text-slate-300">
          KPI calcolati da Supabase sul mese corrente. Nessun Excel, solo
          chiusure, entrate extra e uscite registrate qui.
        </p>
        <div className="grid sm:grid-cols-3 gap-3 text-sm">
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 px-3 py-3">
            <div className="text-[11px] text-slate-400 mb-1">Ricavi mese</div>
            <div className="text-base font-semibold text-emerald-300">
              {formatEuro(kpi.ricaviMese)}
            </div>
          </div>
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 px-3 py-3">
            <div className="text-[11px] text-slate-400 mb-1">Netto reale</div>
            <div className="text-base font-semibold text-amber-300">
              {formatEuro(kpi.nettoReale)}
            </div>
          </div>
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 px-3 py-3">
            <div className="text-[11px] text-slate-400 mb-1">
              IVA debito (extra)
            </div>
            <div className="text-base font-semibold text-orange-300">
              {formatEuro(kpi.ivaDebitoTot)}
            </div>
          </div>
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 px-3 py-3">
            <div className="text-[11px] text-slate-400 mb-1">Cash flow</div>
            <div className="text-base font-semibold text-red-300">
              {formatEuro(kpi.cashFlow)}
            </div>
          </div>
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 px-3 py-3">
            <div className="text-[11px] text-slate-400 mb-1">
              Fondo cassa mese
            </div>
            <div className="text-base font-semibold text-sky-300">
              {formatEuro(kpi.fondoCassaSett)}
            </div>
          </div>
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800 px-3 py-3">
            <div className="text-[11px] text-slate-400 mb-1">
              % Deviazione Fondo / Scontrini
            </div>
            <div className="text-base font-semibold text-indigo-300">
              {kpi.percDev.toFixed(2)}%
            </div>
          </div>
        </div>
        {loading && (
          <p className="text-xs text-slate-400">Caricamento KPI...</p>
        )}
      </section>
    </div>
  );
}

