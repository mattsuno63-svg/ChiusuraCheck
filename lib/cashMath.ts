export type ChiusuraInput = {
  scontrCash: number;
  dropCash: number;
  monetePrecedenti: number;
  contantiReali: number;
};

export type ChiusuraResult = {
  cashTeorico: number;
  fondoCassa: number;
};

export function computeChiusura(input: ChiusuraInput): ChiusuraResult {
  const cashTeorico =
    input.scontrCash + input.dropCash + input.monetePrecedenti;
  const fondoCassa = input.contantiReali - cashTeorico;
  return { cashTeorico, fondoCassa };
}

export function parseEuro(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return NaN;
  const normalized = trimmed.replace(/\./g, "").replace(",", ".");
  const n = Number(normalized);
  if (!Number.isFinite(n)) return NaN;
  return Math.round(n * 100) / 100;
}

export function formatEuro(value: number): string {
  const n = Number(value) || 0;
  return n.toLocaleString("it-IT", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

