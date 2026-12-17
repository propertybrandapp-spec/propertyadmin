-- ─────────────────────────────────────────────────────────────────────────────
-- PropertyBrands — Migration 042:
--   Capture Google / Visitor Sign-In metadata (email, avatar, provider, last seen)
--   in client_profiles so Admin Panel displays all signed-in website visitors.
-- Run this in: Supabase Dashboard → SQL Editor → New Query → Run
-- Safe to re-run (idempotent).
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.client_profiles add column if not exists email text;
alter table public.client_profiles add column if not exists signin_provider text default 'email';
alter table public.client_profiles add column if not exists signin_source text;
alter table public.client_profiles add column if not exists last_seen_at timestamptz default now();

-- Refresh auth.users trigger so Google OAuth users get full name, email, avatar & provider automatically
create or replace function public.handle_new_client_user()
returns trigger as $$
begin
  insert into public.client_profiles (id, full_name, phone, email, avatar_url, signin_provider, last_seen_at)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'New User'
    ),
    new.raw_user_meta_data->>'phone',
    new.email,
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture'),
    coalesce(new.raw_app_meta_data->>'provider', 'email'),
    now()
  )
  on conflict (id) do update
  set
    email = coalesce(public.client_profiles.email, excluded.email),
    avatar_url = coalesce(public.client_profiles.avatar_url, excluded.avatar_url),
    signin_provider = coalesce(public.client_profiles.signin_provider, excluded.signin_provider),
    last_seen_at = now();
  return new;
end;
$$ language plpgsql security definer;

-- Backfill email/provider for existing auth users missing them in client_profiles
update public.client_profiles cp
set
  email = coalesce(cp.email, au.email),
  avatar_url = coalesce(cp.avatar_url, au.raw_user_meta_data->>'avatar_url', au.raw_user_meta_data->>'picture'),
  signin_provider = coalesce(cp.signin_provider, au.raw_app_meta_data->>'provider', 'email')
from auth.users au
where au.id = cp.id
  and (cp.email is null or cp.signin_provider is null);
