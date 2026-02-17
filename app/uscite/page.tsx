"use client";

import { useEffect, useMemo, useState } from "react";
import { getSupabaseClient } from "@/lib/supabaseClient";
import { formatEuro, parseEuro } from "@/lib/cashMath";

type UscitaRow = {
  id: string;
  data_mov: string;
  descrizione: string;
  importo: number;
  tipo: "ASSEGINO" | "FATTURA" | "ALTRO";
  giorni_scadenza: number;
  data_scadenza: string | null;
  pagato: boolean;
};

const TIPO_OPZIONI: { label: string; value: UscitaRow["tipo"] }[] = [
  { label: "Assegno", value: "ASSEGINO" },
  { label: "Fattura", value: "FATTURA" },
  { label: "Altro", value: "ALTRO" }
];

const GIORNI_SCADENZA = [0, 30, 60, 90];

export default function UscitePage() {
  const [form, setForm] = useState({
    data_mov: "",
    descrizione: "",
    importo: "",
    tipo: "ASSEGINO" as UscitaRow["tipo"],
    giorni_scadenza: 30
  });
  const [rows, setRows] = useState<UscitaRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    setForm((f) => ({ ...f, data_mov: today }));
    void ensureAffittoForCurrentMonth(today);
    void loadUscite();
  }, []);

  // Affitto 350€ auto-primo giorno mese (se non esiste già)
  async function ensureAffittoForCurrentMonth(todayIso: string) {
    const supabase = getSupabaseClient();
    const year = todayIso.slice(0, 4);
    const month = todayIso.slice(5, 7);
    const firstDay = `${year}-${month}-01`;

    const { data, error } = await supabase
      .from("uscite")
      .select("id")
      .eq("descrizione", "Affitto 350€ auto")
      .eq("data_mov", firstDay)
      .limit(1);

    if (error) {
      console.error("Errore check affitto", error);
      return;
    }

    if (data && data.length > 0) return;

    const { error: insertError } = await supabase.from("uscite").insert({
      data_mov: firstDay,
      descrizione: "Affitto 350€ auto",
      importo: 350,
      tipo: "ALTRO",
      giorni_scadenza: 0,
      data_scadenza: firstDay,
      pagato: false
    });

    if (insertError) {
      console.error("Errore inserimento affitto", insertError);
    }
  }

  async function loadUscite() {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("uscite")
      .select("*")
      .order("data_scadenza", { ascending: true })
      .order("created_at", { ascending: false });

    if (error) {
      console.error(error);
      setError("Errore nel caricamento delle uscite.");
      return;
    }

    setRows(data as UscitaRow[]);
  }

  function handleChange<K extends keyof typeof form>(field: K, value: typeof form[K]) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function computeScadenza(dataMov: string, giorni: number): string | null {
    if (!dataMov) return null;
    const d = new Date(dataMov);
    if (Number.isNaN(d.getTime())) return null;
    d.setDate(d.getDate() + giorni);
    return d.toISOString().slice(0, 10);
  }

  async function handleSalva() {
    setError(null);

    const importo = parseEuro(form.importo);
    if (!form.data_mov || !form.descrizione || !Number.isFinite(importo) || importo <= 0) {
      setError("Data, descrizione e importo sono obbligatori (importo > 0).");
      return;
    }

    const dataScad = computeScadenza(form.data_mov, form.giorni_scadenza);

    setSaving(true);
    const supabase = getSupabaseClient();
    const { error } = await supabase.from("uscite").insert({
      data_mov: form.data_mov,
      descrizione: form.descrizione,
      importo,
      tipo: form.tipo,
      giorni_scadenza: form.giorni_scadenza,
      data_scadenza: dataScad,
      pagato: false
    });
    setSaving(false);

    if (error) {
      console.error(error);
      setError("Errore nel salvataggio dell'uscita.");
      return;
    }

    await loadUscite();
  }

  function daysDiffFromToday(dateStr: string | null): number | null {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return null;
    const today = new Date();
    const ms = d.getTime() - new Date(today.toISOString().slice(0, 10)).getTime();
    return Math.round(ms / (1000 * 60 * 60 * 24));
  }

  const enriched = useMemo(
    () =>
      rows.map((r) => {
        const diff = daysDiffFromToday(r.data_scadenza);
        return {
          ...r,
          giorniAllaScadenza: diff
        };
      }),
    [rows]
  );

  return (
    <div className="flex flex-col gap-4 h-full text-sm">
      <section className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-4 shadow-lg shadow-black/60">
        <h1 className="text-base font-semibold mb-3">
          Uscite, assegni e scadenze
        </h1>
        <div className="grid md:grid-cols-2 gap-3 text-xs">
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-slate-300">
                  Data movimento <span className="text-red-400">*</span>
                </span>
                <input
                  type="date"
                  value={form.data_mov}
                  onChange={(e) => handleChange("data_mov", e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-slate-300">
                  Descrizione <span className="text-red-400">*</span>
                </span>
                <input
                  type="text"
                  placeholder="Affitto, Assegno #123, ecc."
                  value={form.descrizione}
                  onChange={(e) =>
                    handleChange("descrizione", e.target.value)
                  }
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-slate-300">
                Importo (€) <span className="text-red-400">*</span>
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={form.importo}
                onChange={(e) => handleChange("importo", e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-slate-300">Tipo</span>
                <select
                  value={form.tipo}
                  onChange={(e) =>
                    handleChange("tipo", e.target.value as UscitaRow["tipo"])
                  }
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
                >
                  {TIPO_OPZIONI.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-slate-300">Scadenza (giorni)</span>
                <select
                  value={form.giorni_scadenza}
                  onChange={(e) =>
                    handleChange("giorni_scadenza", Number(e.target.value))
                  }
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-xs"
                >
                  {GIORNI_SCADENZA.map((g) => (
                    <option key={g} value={g}>
                      {g === 0 ? "Nessuna" : `${g} gg`}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSalva}
              className="mt-2 inline-flex px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-medium"
            >
              {saving ? "Salvo..." : "Aggiungi uscita"}
            </button>
            {error && (
              <p className="text-xs text-red-400 mt-1" aria-live="polite">
                {error}
              </p>
            )}
          </div>
          <div className="space-y-2 text-xs">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3">
              <p className="text-slate-300 mb-1 font-semibold">
                Regole rapide
              </p>
              <ul className="list-disc list-inside text-slate-400 space-y-0.5">
                <li>Nessuna IVA qui: solo cash flow e scadenze.</li>
                <li>
                  Assegni 30/60/90 gg: usa il campo scadenza per calcolare il
                  conto alla rovescia.
                </li>
                <li>
                  Affitto 350€: puoi inserire un movimento fisso ogni 1° del
                  mese (in futuro automatizzabile via script).
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800/80 bg-slate-950/70 p-3 shadow-inner shadow-black/60 flex-1 overflow-auto text-xs">
        <div className="flex items-center justify-between mb-2">
          <span className="font-semibold text-slate-200">
            Uscite & scadenze
          </span>
        </div>
        <div className="overflow-auto max-h-64 rounded-xl border border-slate-800">
          <table className="min-w-full text-[11px]">
            <thead className="bg-slate-900/90 sticky top-0 z-10">
              <tr>
                <th className="px-2 py-1 text-left font-medium text-slate-300">
                  Data mov.
                </th>
                <th className="px-2 py-1 text-left font-medium text-slate-300">
                  Descrizione
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  Importo
                </th>
                <th className="px-2 py-1 text-left font-medium text-slate-300">
                  Scadenza
                </th>
                <th className="px-2 py-1 text-right font-medium text-slate-300">
                  Giorni
                </th>
              </tr>
            </thead>
            <tbody>
              {enriched.map((r) => {
                const diff = r.giorniAllaScadenza;
                const isOverdue = diff != null && diff < 0;
                const diffLabel =
                  diff == null
                    ? "-"
                    : diff === 0
                    ? "oggi"
                    : diff > 0
                    ? `${diff} gg`
                    : `${Math.abs(diff)} gg fa`;
                return (
                  <tr
                    key={r.id}
                    className={`odd:bg-slate-900/80 even:bg-slate-900/60 ${
                      isOverdue ? "text-red-200" : ""
                    }`}
                  >
                    <td className="px-2 py-1 text-left">{r.data_mov}</td>
                    <td className="px-2 py-1 text-left">{r.descrizione}</td>
                    <td className="px-2 py-1 text-right">
                      {formatEuro(r.importo)}
                    </td>
                    <td className="px-2 py-1 text-left">
                      {r.data_scadenza ?? "-"}
                    </td>
                    <td className="px-2 py-1 text-right">{diffLabel}</td>
                  </tr>
                );
              })}
              {enriched.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-2 py-3 text-center text-slate-400"
                  >
                    Nessuna uscita registrata.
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

