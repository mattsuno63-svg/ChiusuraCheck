-- Schema Supabase per Calcolatore Guadagni Pro
-- Lancia questo file una volta nel SQL editor di Supabase.

-- Abilito estensione per gen_random_uuid (di solito già attiva su Supabase)
create extension if not exists "pgcrypto";

-- =========================================
-- TABELLA: chiusure (Chiusura Giornaliera)
-- Usata in:
-- - /chiusure
-- - /report
-- - / (dashboard) per KPI mensili
-- =========================================
create table if not exists public.chiusure (
  id uuid primary key default gen_random_uuid(),

  -- data della chiusura (YYYY-MM-DD), usata per filtri e range
  data date not null,

  -- scontrinato cash
  scontr_cash numeric(12,2) not null,

  -- scontrinato via POS (solo per KPI, NON nella logica cash teorico)
  scontr_pos numeric(12,2) not null default 0,

  -- scontrinato totale (cash + POS), solo info
  scontr_totale numeric(12,2) not null default 0,

  -- quota art.74 IVA 22% (solo info per report/commercialista)
  scontr_art74_22 numeric(12,2) not null default 0,

  -- contante tolto dal cassetto
  drop_cash numeric(12,2) not null,

  -- monete accumulate dal giorno prima
  monete_precedenti numeric(12,2) not null,

  -- contanti reali contati a fine giornata
  contanti_reali numeric(12,2) not null,

  -- monete lasciate oggi per il giorno dopo
  monete_oggi numeric(12,2) not null default 0,

  -- cash teorico calcolato (scontrCash + dropCash + monetePrecedenti)
  cash_teorico numeric(12,2) not null,

  -- fondo cassa (contantiReali - cashTeorico)
  fondo_cassa numeric(12,2) not null,

  -- audit
  created_at timestamptz not null default timezone('utc', now())
);

-- Indici utili per le query che fai in app
create index if not exists idx_chiusure_data
  on public.chiusure (data);

create index if not exists idx_chiusure_created_at
  on public.chiusure (created_at desc);

-- =========================================
-- TABELLA: entrate_extra (Entrate Extra con IVA)
-- Usata in:
-- - /entrate
-- - / (dashboard) per KPI Ricavi / IVA debito
-- =========================================
create table if not exists public.entrate_extra (
  id uuid primary key default gen_random_uuid(),

  -- data dell'incasso
  data date not null,

  -- descrizione tipo "TIM", "Poste", ecc.
  voce text not null,

  -- importo lordo incassato (IVA inclusa se presente)
  importo_lordo numeric(12,2) not null,

  -- aliquota IVA in percentuale (22,10,5,4,0) oppure NULL per forfettario
  iva_percent integer null,

  -- imponibile calcolato
  imponibile numeric(12,2) not null,

  -- IVA debito calcolata
  iva_debito numeric(12,2) not null,

  -- audit
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_entrate_extra_data
  on public.entrate_extra (data);

create index if not exists idx_entrate_extra_created_at
  on public.entrate_extra (created_at desc);

-- =========================================
-- TABELLA: uscite (uscite, assegni, scadenze)
-- Usata in:
-- - /uscite
-- - / (dashboard) per KPI uscite, cash flow, netto reale
-- =========================================
create table if not exists public.uscite (
  id uuid primary key default gen_random_uuid(),

  -- data movimento (quando nasce l'uscita)
  data_mov date not null,

  -- descrizione libera (Affitto, Assegno #123, ecc.)
  descrizione text not null,

  -- importo uscita (valore positivo, gestione segno lato UI/logica)
  importo numeric(12,2) not null,

  -- tipo movimento: ASSEGINO | FATTURA | ALTRO
  tipo text not null check (tipo in ('ASSEGINO', 'FATTURA', 'ALTRO')),

  -- giorni alla scadenza (0,30,60,90...)
  giorni_scadenza integer not null default 0,

  -- data di scadenza effettiva (può essere NULL se non c'è scadenza)
  data_scadenza date null,

  -- flag se pagato/chiuso (per futuro, ora default false)
  pagato boolean not null default false,

  -- audit
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_uscite_data_mov
  on public.uscite (data_mov);

create index if not exists idx_uscite_data_scadenza
  on public.uscite (data_scadenza);

create index if not exists idx_uscite_created_at
  on public.uscite (created_at desc);

-- =========================================
-- NOTE RLS (Row Level Security)
-- =========================================
-- Per questo MVP stai usando l'anon key dal browser senza user_id.
-- Quindi:
--  - NON abilito RLS, così l'anon può leggere/scrivere su queste tabelle.
--  - Quando/Se aggiungi auth utenti, potrai:
--      alter table public.chiusure enable row level security;
--      alter table public.entrate_extra enable row level security;
--      alter table public.uscite enable row level security;
--    + creare policy con user_id.

