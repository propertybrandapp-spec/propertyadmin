-- ─────────────────────────────────────────────────────────────────────────────
-- PropertyBrands — Migration 041:
--   1. Drop restrictive CHECK constraints on listings.possession and listings.listing_type
--      so 'New Launch', 'Pre-Launch', etc. save natively without DB errors
--   2. Ensure 'New Launch' and 'Pre-Launch' exist in listing_field_options
--   3. Create market_news & newsletter_subscribers tables for Live Market News & Subscriptions
-- Run this in: Supabase Dashboard → SQL Editor → New Query → Run
-- Safe to re-run (idempotent).
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. Drop restrictive CHECK constraints on listings.possession & listings.listing_type ──
do $$
declare
  r record;
begin
  for r in
    select conname
    from pg_constraint
    where conrelid = 'public.listings'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) ilike '%possession%'
        or pg_get_constraintdef(oid) ilike '%listing_type%'
      )
      and conname not ilike '%possession_certificate_status%'
  loop
    execute format('alter table public.listings drop constraint if exists %I', r.conname);
  end loop;
end $$;

-- ── 2. Seed 'New Launch' and 'Pre-Launch' in listing_field_options ────────────
insert into public.listing_field_options (field_type, value, display_order)
select v.ft, v.val, v.ord
from (
  values
    ('possession', 'Ready to Move', 1),
    ('possession', 'Under Construction', 2),
    ('possession', 'New Launch', 3),
    ('possession', 'Pre-Launch', 4),
    ('tag', 'Pre-Launch', 9)
) as v(ft, val, ord)
where not exists (
  select 1 from public.listing_field_options o
  where o.field_type = v.ft and o.value = v.val
);

-- ── 3. Live Market News table ─────────────────────────────────────────────────
create table if not exists public.market_news (
  id uuid primary key default gen_random_uuid(),
  tag text not null default 'Market',
  tag_color text not null default 'bg-blue-100 text-[#1565C0]',
  headline text not null,
  summary text,
  source text not null default 'PropertyBrands Research',
  published_label text not null default 'Today',
  source_url text,
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.market_news enable row level security;

drop policy if exists "Public can view active market news" on public.market_news;
create policy "Public can view active market news"
  on public.market_news for select
  using (is_active = true);

drop policy if exists "Admins can manage market news" on public.market_news;
create policy "Admins can manage market news"
  on public.market_news for all
  using (auth.uid() in (select id from public.admin_profiles))
  with check (auth.uid() in (select id from public.admin_profiles));

insert into public.market_news (tag, tag_color, headline, summary, source, published_label, display_order)
select v.tag, v.tag_color, v.headline, v.summary, v.source, v.published_label, v.display_order
from (
  values
    (
      'Policy',
      'bg-blue-100 text-[#1565C0]',
      'Govt extends PMAY urban housing credit subsidy support through 2026–27',
      'Eligible first-time homebuyers across EWS, LIG, and MIG categories can continue claiming interest subvention benefits on home loans. Developers across Tier-2 cities expect stronger demand in affordable and mid-segment housing corridors.',
      'Economic Times',
      '2 hours ago',
      1
    ),
    (
      'Infrastructure',
      'bg-green-100 text-emerald-700',
      'Ring Road & Metro Feeder Phase 2 approved — 18 emerging localities to benefit',
      'With improved arterial road connectivity and faster transit commute times, peripheral residential and plotted development belts are projected to see steady land appreciation and improved livability over the next 24 months.',
      'Times of India',
      '5 hours ago',
      2
    ),
    (
      'Market',
      'bg-purple-100 text-purple-700',
      'Residential property registrations rise 22% YoY led by 3 BHK & plotted developments',
      'End-user demand remains resilient across gated communities and plotted layouts, with buyers prioritizing RERA-verified titles, spacious balconies, and ready civic infrastructure.',
      'PropertyBrands Research',
      'Yesterday',
      3
    ),
    (
      'RERA',
      'bg-orange-100 text-orange-700',
      'State RERA enforces stricter quarterly construction progress & escrow audits',
      'Homebuyers now gain clearer milestone visibility on pre-launch and under-construction projects, strengthening confidence in verified builder timelines.',
      'State RERA Desk',
      '2 days ago',
      4
    ),
    (
      'Rates',
      'bg-[#FEE2E2] text-[#DC2626]',
      'Major banks introduce festive & green-home home loan rate concessions from 8.35%',
      'Leading public and private sector lenders are offering lower spreads for high-credit-score borrowers and IGBC-certified residential projects.',
      'RBI / Banking Bureau',
      '3 days ago',
      5
    )
) as v(tag, tag_color, headline, summary, source, published_label, display_order)
where not exists (select 1 from public.market_news limit 1);

-- ── 4. Newsletter Subscribers table ───────────────────────────────────────────
create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  source text default 'blog',
  created_at timestamptz not null default now()
);

alter table public.newsletter_subscribers enable row level security;

drop policy if exists "Anyone can subscribe to newsletter" on public.newsletter_subscribers;
create policy "Anyone can subscribe to newsletter"
  on public.newsletter_subscribers for insert
  with check (true);

drop policy if exists "Admins can view newsletter subscribers" on public.newsletter_subscribers;
create policy "Admins can view newsletter subscribers"
  on public.newsletter_subscribers for select
  using (auth.uid() in (select id from public.admin_profiles));
