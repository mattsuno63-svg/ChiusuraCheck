"use client";

import { useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { formatEuro, parseEuro } from "@/lib/cashMath";

type EntrataRow = {
  id: string;
  data: string;
  voce: string;
  importo_lordo: number;
  iva_percent: number | null;
  imponibile: number;
  iva_debito: number;
};

type IvaOption = {
  label: string;
  value: number | "FORFETTARIO";
};

const IVA_OPTIONS: IvaOption[] = [
  { label: "22% - Ordinaria", value: 22 },
  { label: "10% - Ristorazione/Spedizioni", value: 10 },
  { label: "5% - Ridotta UE", value: 5 },
  { label: "4% - Essenziali", value: 4 },
  { label: "0% - Esenti", value: 0 },
  { label: "Forfettario - No IVA", value: "FORFETTARIO" }
];

export default function EntratePage() {
  const [form, setForm] = useState({
    data: "",
    voce: "",
    importoLordo: "",
    ivaIndex: 0
  });
  const [calc, setCalc] = useState<{
    imponibile: number;
    iva: number;
  } | null>(null);
  const [rows, setRows] = useState<EntrataRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    setForm((f) => ({ ...f, data: today }));
    void loadEntrate();
  }, []);

  async function loadEntrate() {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("entrate_extra")
      .select("*")
      .order("data", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      console.error(error);
      setError("Errore nel caricamento delle entrate.");
      return;
    }

    setRows(data as EntrataRow[]);
  }

  function handleChange<K extends keyof typeof form>(field: K, value: typeof form[K]) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function handleCalcola() {
    setError(null);

    const lordo = parseEuro(form.importoLordo);
    if (!form.data || !form.voce || !Number.isFinite(lordo) || lordo <= 0) {
      setCalc(null);
      setError("Inserisci data, voce e importo lordo valido (> 0).");
      return;
    }

    const ivaOpt = IVA_OPTIONS[form.ivaIndex];
    let imponibile: number;
    let iva: number;

    if (ivaOpt.value === "FORFETTARIO" || ivaOpt.value === 0) {
      imponibile = lordo;
      iva = 0;
    } else {
      const ivaPerc = ivaOpt.value as number;
      imponibile = lordo / (1 + ivaPerc / 100);
      // arrotondiamo ai centesimi
      imponibile = Math.round(imponibile * 100) / 100;
      iva = lordo - imponibile;
      iva = Math.round(iva * 100) / 100;
    }

    setCalc({ imponibile, iva });
  }

  async function handleSalva() {
    if (!calc) {
      setError("Prima calcola, poi salva.");
      return;
    }

    setSaving(true);
    setError(null);

    const supabase = getSupabaseClient();
    const lordo = parseEuro(form.importoLordo);
    const ivaOpt = IVA_OPTIONS[form.ivaIndex];
    const ivaPercent =
      ivaOpt.value === "FORFETTARIO" ? null : (ivaOpt.value as number);

    const { error } = await supabase.from("entrate_extra").insert({
      data: form.data,
      voce: form.voce,
      importo_lordo: lordo,
      iva_percent: ivaPercent,
      imponibile: calc.imponibile,
      iva_debito: calc.iva
    });

    setSaving(false);

    if (error) {
      console.error(error);
      setError("Errore durante il salvataggio.");
      return;
    }

    await loadEntrate();
  }

  const ivaLabel = IVA_OPTIONS[form.ivaIndex]?.label ?? "";

  return (
    <div className="flex flex-col gap-4 h-full">
      <section className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-4 shadow-lg shadow-black/60 text-sm">
        <h1 className="text-base font-semibold mb-3">Entrate Extra (IVA)</h1>
        <div className="grid md:grid-cols-2 gap-3">
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-slate-300">
                  Data <span className="text-red-400">*</span>
                </span>
                <input
                  type="date"
                  value={form.data}
                  onChange={(e) => handleChange("data", e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-slate-300">
                  Voce <span className="text-red-400">*</span>
                </span>
                <input
                  type="text"
                  placeholder="TIM, Poste, ecc."
                  value={form.voce}
                  onChange={(e) => handleChange("voce", e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-slate-300">
                Importo lordo (€) <span className="text-red-400">*</span>
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={form.importoLordo}
                onChange={(e) => handleChange("importoLordo", e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-slate-300">IVA</span>
              <select
                value={form.ivaIndex}
                onChange={(e) =>
                  handleChange("ivaIndex", Number(e.target.value))
                }
                className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
              >
                {IVA_OPTIONS.map((opt, idx) => (
                  <option key={opt.label} value={idx}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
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
                disabled={!calc || saving}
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
          <div className="space-y-2 text-xs">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="flex justify-between mb-1.5">
                <span className="text-slate-400">Regime IVA</span>
                <span className="font-semibold text-slate-100">
                  {ivaLabel}
                </span>
              </div>
              <div className="flex justify-between mb-1.5">
                <span className="text-slate-400">Imponibile</span>
                <span className="font-semibold">
                  {calc ? formatEuro(calc.imponibile) : "€0,00"}
                </span>
              </div>
              <div className="flex justify-between mb-1.5">
                <span className="text-slate-400">IVA debito</span>
                <span className="font-semibold text-amber-300">
                  {calc ? formatEuro(calc.iva) : "€0,00"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Cash reale</span>
                <span className="font-semibold text-emerald-300">
                  {calc ? formatEuro(calc.imponibile) : "€0,00"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-3 shadow-inner shadow-black/60 flex-1 overflow-auto text-xs">
        <div className="flex items-center justify-between mb-2">
          <span className="font-semibold text-slate-200">
            Storico entrate extra
          </span>
        </div>
        <div className="overflow-auto max-h-64 rounded-xl border border-slate-800">
          <table className="min-w-full text-[11px]">
            <thead className="bg-slate-900/90 sticky top-0 z-10">
              <tr>
                <th className="px-2 py-1 text-left font-medium text-slate-300">
                  Data
                </th>
                <th className="px-2 py-1 text-left font-medium text-slate-300">
                  Voce
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  Lordo
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  Imponibile
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  IVA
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
                  <td className="px-2 py-1 text-left text-slate-200">
                    {r.voce}
                  </td>
                  <td className="px-2 py-1 text-right text-slate-100">
                    {formatEuro(r.importo_lordo)}
                  </td>
                  <td className="px-2 py-1 text-right text-slate-100">
                    {formatEuro(r.imponibile)}
                  </td>
                  <td className="px-2 py-1 text-right text-amber-200">
                    {formatEuro(r.iva_debito)}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-2 py-3 text-center text-slate-400"
                  >
                    Nessuna entrata registrata.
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

