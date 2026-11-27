create table if not exists public.campus_sync_events (
  id uuid primary key default gen_random_uuid(),
  identity text not null unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  data jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.campus_sync_events enable row level security;
revoke all on public.campus_sync_events from anon, authenticated;
grant select, insert, update on public.campus_sync_events to service_role;
