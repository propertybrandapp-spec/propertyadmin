-- ─────────────────────────────────────────────────────────────────────────────
-- PropertyBrands — Migration 040:
--   1. Rental Agreement PDF fields in site_settings
--   2. Updated Construction Stage values (Excavation, Foundation, Structure, Brickwork, Finishing, Ready to move)
--   3. Additional Plot fields (plot_dimensions, plot_frontage_ft, plot_open_sides, plot_orientation, soil_type, water_connection, electricity_connection)
--   4. Community Type & Resident Profile on listings and projects
-- Run this in: Supabase Dashboard → SQL Editor → New Query → Run
-- Safe to re-run (idempotent).
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. Rental Agreement PDF in site_settings ──────────────────────────────────
alter table public.site_settings add column if not exists rental_agreement_pdf_url text;
alter table public.site_settings add column if not exists rental_agreement_title text default 'Standard Residential Rent Agreement';
alter table public.site_settings add column if not exists rental_agreement_notes text;
alter table public.site_settings add column if not exists rental_agreement_updated_at timestamptz;

-- ── 2. Construction Stage on listings & projects ──────────────────────────────
-- Drop old strict CHECK constraint on projects.construction_stage (from migration_016)
-- so all new stages (Excavation, Foundation, Structure, Brickwork, Finishing, Ready to move)
-- as well as any existing legacy values save cleanly.
do $$
declare
  r record;
begin
  for r in
    select conname
    from pg_constraint
    where conrelid = 'public.projects'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%construction_stage%'
  loop
    execute format('alter table public.projects drop constraint if exists %I', r.conname);
  end loop;
end $$;

alter table public.listings add column if not exists construction_stage text;

-- ── 3. Plot-specific fields on listings ───────────────────────────────────────
alter table public.listings add column if not exists plot_dimensions text;
alter table public.listings add column if not exists plot_frontage_ft numeric;
alter table public.listings add column if not exists plot_open_sides integer;
alter table public.listings add column if not exists plot_orientation text;
alter table public.listings add column if not exists soil_type text;
alter table public.listings add column if not exists water_connection text;
alter table public.listings add column if not exists electricity_connection text;

-- ── 4. Community Type & Resident Profile ──────────────────────────────────────
alter table public.listings add column if not exists community_type text;
alter table public.listings add column if not exists resident_profile text;
alter table public.projects add column if not exists community_type text;
alter table public.projects add column if not exists resident_profile text;
