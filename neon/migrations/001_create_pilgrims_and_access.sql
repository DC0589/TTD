create schema if not exists app_private;
revoke all on schema app_private from public;

create table if not exists app_private.user_access (
  user_id text primary key,
  email text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  role text not null default 'user'
    check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

create index if not exists user_access_pending_created_idx
  on app_private.user_access (created_at)
  where status = 'pending' and role = 'user';

create table if not exists public.pilgrims (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null,
  full_name text not null check (char_length(full_name) between 2 and 100),
  details_ciphertext text not null
    check (char_length(details_ciphertext) between 1 and 4096)
    check (details_ciphertext like 'v1.%'),
  created_at timestamptz not null default now()
);

create index if not exists pilgrims_owner_created_idx
  on public.pilgrims (owner_id, created_at desc);

alter table public.pilgrims enable row level security;
alter table public.pilgrims force row level security;

revoke all on public.pilgrims from public;
grant usage on schema public to authenticated;
grant select, insert, delete on public.pilgrims to authenticated;

create policy "pilgrims_select_own"
  on public.pilgrims for select
  to authenticated
  using (owner_id = (select auth.user_id()));

create policy "pilgrims_insert_own"
  on public.pilgrims for insert
  to authenticated
  with check (owner_id = (select auth.user_id()));

create policy "pilgrims_delete_own"
  on public.pilgrims for delete
  to authenticated
  using (owner_id = (select auth.user_id()));
