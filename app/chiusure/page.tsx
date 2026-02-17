"use client";

import { useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabaseClient";
import {
  computeChiusura,
  formatEuro,
  parseEuro,
  type ChiusuraResult
} from "@/lib/cashMath";

type ChiusuraRow = {
  id: string;
  data: string;
  scontr_cash: number;
  scontr_pos: number | null;
  scontr_totale: number | null;
  scontr_art74_22: number | null;
  drop_cash: number;
  monete_precedenti: number;
  contanti_reali: number;
  monete_oggi: number;
  cash_teorico: number;
  fondo_cassa: number;
};

export default function ChiusurePage() {
  const [form, setForm] = useState({
    data: "",
    scontrCash: "",
    scontrPos: "",
    scontrTotale: "",
    scontrArt74: "",
    dropCash: "",
    monetePrecedenti: "",
    contantiReali: "",
    moneteOggi: ""
  });
  const [result, setResult] = useState<ChiusuraResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState<ChiusuraRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    setForm((f) => ({ ...f, data: today }));
    void loadLastChiusure();
  }, []);

  async function loadLastChiusure() {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("chiusure")
      .select("*")
      .order("data", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) {
      console.error(error);
      setError("Errore nel caricamento delle chiusure.");
      return;
    }

    setRows(data as ChiusuraRow[]);

    if (data && data.length > 0) {
      const last = data[0] as ChiusuraRow;
      setForm((f) => ({
        ...f,
        monetePrecedenti: last.monete_oggi
          ? last.monete_oggi.toLocaleString("it-IT", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2
            })
          : ""
      }));
    }
  }

  function handleChange(
    field: keyof typeof form,
    value: string
  ) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleCalcola() {
    setError(null);

    const scontrCash = parseEuro(form.scontrCash);
    const scontrPos = parseEuro(form.scontrPos || "0");
    const dropCash = parseEuro(form.dropCash);
    const monetePrecedenti = parseEuro(form.monetePrecedenti);
    const contantiReali = parseEuro(form.contantiReali);
    const scontrArt74 = parseEuro(form.scontrArt74 || "0");

    if (
      !form.data ||
      [scontrCash, dropCash, monetePrecedenti, contantiReali].some(
        (v) => !Number.isFinite(v) || v < 0
      )
    ) {
      setResult(null);
      setError("Controlla data e importi: solo € con due decimali.");
      return;
    }

    // Scontrinato totale = cash + POS (info per KPI, NON entra nel Cash Teorico)
    const scontrTotale =
      scontrCash + (Number.isFinite(scontrPos) ? scontrPos : 0);

    setForm((f) => ({
      ...f,
      scontrTotale: scontrTotale.toLocaleString("it-IT", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }),
      scontrArt74: Number.isFinite(scontrArt74)
        ? scontrArt74.toLocaleString("it-IT", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
          })
        : f.scontrArt74
    }));

    const computed = computeChiusura({
      scontrCash,
      dropCash,
      monetePrecedenti,
      contantiReali
    });
    setResult(computed);

    if (Math.abs(computed.fondoCassa) > 20) {
      playAlertBeep();
    }
  }

  async function handleSalva() {
    if (!result) {
      setError("Prima calcola, poi salva.");
      return;
    }

    setSaving(true);
    setError(null);

    const { cashTeorico, fondoCassa } = result;

    const scontrCash = parseEuro(form.scontrCash);
    const scontrPos = parseEuro(form.scontrPos || "0");
    const scontrTotale =
      scontrCash + (Number.isFinite(scontrPos) ? scontrPos : 0);
    const scontrArt74 = parseEuro(form.scontrArt74 || "0");

    const supabase = getSupabaseClient();
    const { error } = await supabase.from("chiusure").insert({
      data: form.data,
      scontr_cash: scontrCash,
      scontr_pos: Number.isFinite(scontrPos) ? scontrPos : 0,
      scontr_totale: scontrTotale,
      scontr_art74_22: Number.isFinite(scontrArt74) ? scontrArt74 : 0,
      drop_cash: parseEuro(form.dropCash),
      monete_precedenti: parseEuro(form.monetePrecedenti),
      contanti_reali: parseEuro(form.contantiReali),
      monete_oggi: parseEuro(form.moneteOggi || "0"),
      cash_teorico: cashTeorico,
      fondo_cassa: fondoCassa
      // user_id: ... (quando abilitiamo auth)
    });

    setSaving(false);

    if (error) {
      console.error(error);
      setError("Errore durante il salvataggio.");
      return;
    }

    await loadLastChiusure();
  }

  const diffBadge =
    result != null
      ? Math.abs(result.fondoCassa) > 20
        ? "bg-red-900/60 text-red-200 border border-red-500/60"
        : Math.abs(result.fondoCassa) < 5
        ? "bg-emerald-900/50 text-emerald-200 border border-emerald-500/70"
        : "bg-amber-900/60 text-amber-100 border border-amber-500/60"
      : "bg-slate-800 text-slate-200 border border-slate-600";

  function playAlertBeep() {
    try {
      const Ctx =
        (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch (e) {
      console.warn("Beep non disponibile", e);
    }
  }

  return (
    <div className="flex flex-col gap-4 h-full">
      <section className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4 shadow-lg shadow-black/60">
        <h1 className="text-base font-semibold mb-3">
          Chiusura Giornaliera (Supabase)
        </h1>
        <div className="grid md:grid-cols-2 gap-3 text-sm">
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-slate-300">
                  Data <span className="text-red-400">*</span>
                </span>
                <input
                  type="date"
                  value={form.data}
                  onChange={(e) => handleChange("data", e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-slate-300">
                  Scontrinati Cash (€) <span className="text-red-400">*</span>
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={form.scontrCash}
                  onChange={(e) =>
                    handleChange("scontrCash", e.target.value)
                  }
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-slate-300">
                  Drop Cash (€) <span className="text-red-400">*</span>
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={form.dropCash}
                  onChange={(e) => handleChange("dropCash", e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-slate-300">
                  Monete precedenti (€){" "}
                  <span className="text-red-400">*</span>
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={form.monetePrecedenti}
                  onChange={(e) =>
                    handleChange("monetePrecedenti", e.target.value)
                  }
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-slate-300">
                  Contanti reali contati (€){" "}
                  <span className="text-red-400">*</span>
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={form.contantiReali}
                  onChange={(e) =>
                    handleChange("contantiReali", e.target.value)
                  }
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-slate-300">Scontrinati POS (€)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={form.scontrPos}
                  onChange={(e) =>
                    handleChange("scontrPos", e.target.value)
                  }
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-slate-300">
                  Monete di oggi (€)
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={form.moneteOggi}
                  onChange={(e) =>
                    handleChange("moneteOggi", e.target.value)
                  }
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
                />
              </label>
              <div className="grid grid-rows-2 gap-1 text-xs text-slate-300">
                <div>
                  <span className="block mb-1">Scontrinato totale (€)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={form.scontrTotale}
                    readOnly
                    className="w-full rounded-lg border border-slate-700 bg-slate-900/60 px-2 py-1.5 text-[11px] text-slate-300"
                  />
                </div>
                <div>
                  <span className="block mb-1">Art. 74 IVA 22% (€)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={form.scontrArt74}
                    onChange={(e) =>
                      handleChange("scontrArt74", e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-[11px]"
                  />
                </div>
              </div>
            </div>
            <div className="flex gap-2 mt-2">
              <button
                type="button"
                onClick={handleCalcola}
                className="px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-xs font-medium"
              >
                Calcola
              </button>
              <button
                type="button"
                disabled={!result || saving}
                onClick={handleSalva}
                className="px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-medium"
              >
                {saving ? "Salvo..." : "Salva"}
              </button>
            </div>
            {error && (
              <p className="text-xs text-red-400 mt-1" aria-live="polite">
                {error}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
              <div className="flex justify-between mb-2">
                <span className="text-slate-400">Cash teorico</span>
                <span className="font-semibold">
                  {result ? formatEuro(result.cashTeorico) : "€0,00"}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Fondo cassa</span>
                <span
                  className={`px-2 py-1 rounded-full border text-[11px] font-semibold ${diffBadge}`}
                >
                  {result ? formatEuro(result.fondoCassa) : "€0,00"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-3 shadow-inner shadow-black/60 flex-1 overflow-auto">
        <div className="flex items-center justify-between mb-2 text-xs">
          <span className="font-semibold text-slate-200">
            Storico ultime chiusure
          </span>
        </div>
        <div className="overflow-auto max-h-64 rounded-xl border border-slate-800">
          <table className="min-w-full text-[11px]">
            <thead className="bg-slate-900/90 sticky top-0 z-10">
              <tr>
                <th className="px-2 py-1 text-left font-medium text-slate-300">
                  Data
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  ScontrCash
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  ScontrPOS
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  ScontrTot
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  DropCash
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  ContantiReali
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  FondoCassa
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  className="odd:bg-slate-900/80 even:bg-slate-900/60"
                >
                  <td className="px-2 py-1 text-left text-slate-200">
                    {r.data}
                  </td>
                  <td className="px-2 py-1 text-right text-slate-100">
                    {formatEuro(r.scontr_cash)}
                  </td>
                  <td className="px-2 py-1 text-right text-slate-100">
                    {formatEuro(r.scontr_pos ?? 0)}
                  </td>
                  <td className="px-2 py-1 text-right text-slate-100">
                    {formatEuro(r.scontr_totale ?? r.scontr_cash ?? 0)}
                  </td>
                  <td className="px-2 py-1 text-right text-slate-100">
                    {formatEuro(r.drop_cash)}
                  </td>
                  <td className="px-2 py-1 text-right text-slate-100">
                    {formatEuro(r.contanti_reali)}
                  </td>
                  <td className="px-2 py-1 text-right text-slate-100">
                    {formatEuro(r.fondo_cassa)}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-2 py-3 text-center text-slate-400"
                  >
                    Nessuna chiusura salvata ancora.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

