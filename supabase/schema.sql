-- Run this once in your Supabase Dashboard -> SQL Editor
create table if not exists public.pickem_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  picks jsonb not null default '{}'::jsonb,
  spreads jsonb not null default '{}'::jsonb,
  ats_mode boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.pickem_state enable row level security;

grant usage on schema public to authenticated, service_role;
grant select, insert, update on public.pickem_state to authenticated, service_role;

create policy "Users can view their own pickem state"
  on public.pickem_state for select
  using (auth.uid() = user_id);

create policy "Users can insert their own pickem state"
  on public.pickem_state for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own pickem state"
  on public.pickem_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
