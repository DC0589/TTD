create schema if not exists app_private;
revoke all on schema app_private from public;

create table if not exists app_private.users (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  email text not null unique check (email = lower(email)),
  password_hash text not null check (password_hash like 'scrypt$16384$8$1$%'),
  email_verified_at timestamptz,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  role text not null default 'user'
    check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists users_pending_created_idx
  on app_private.users (created_at)
  where status = 'pending' and role = 'user' and email_verified_at is not null;

create table if not exists app_private.sessions (
  token_hash char(64) primary key,
  user_id uuid not null references app_private.users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sessions_expiry_idx
  on app_private.sessions (expires_at);

create table if not exists app_private.email_verification_tokens (
  user_id uuid primary key references app_private.users (id) on delete cascade,
  token_hash char(64) not null unique,
  expires_at timestamptz not null
);

create table if not exists app_private.password_reset_tokens (
  user_id uuid primary key references app_private.users (id) on delete cascade,
  token_hash char(64) not null unique,
  expires_at timestamptz not null
);

create table if not exists app_private.auth_rate_limits (
  key_hash char(64) primary key,
  window_started_at timestamptz not null,
  attempts integer not null check (attempts > 0)
);

create index if not exists auth_rate_limits_expiry_idx
  on app_private.auth_rate_limits (window_started_at);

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

drop policy if exists pilgrims_select_own on public.pilgrims;
drop policy if exists pilgrims_insert_own on public.pilgrims;
drop policy if exists pilgrims_delete_own on public.pilgrims;
revoke all on public.pilgrims from public;

do $$
declare
  role_name text;
begin
  foreach role_name in array array['anon', 'anonymous', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = role_name) then
      execute format('revoke all on public.pilgrims from %I', role_name);
    end if;
  end loop;
end
$$;

create policy pilgrims_select_own
  on public.pilgrims for select
  to public
  using (owner_id = nullif(current_setting('app.user_id', true), ''));

create policy pilgrims_insert_own
  on public.pilgrims for insert
  to public
  with check (owner_id = nullif(current_setting('app.user_id', true), ''));

create policy pilgrims_delete_own
  on public.pilgrims for delete
  to public
  using (owner_id = nullif(current_setting('app.user_id', true), ''));

revoke all on all tables in schema app_private from public;

do $$
declare
  role_name text;
begin
  foreach role_name in array array['anon', 'anonymous', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = role_name) then
      execute format('revoke all on schema app_private from %I', role_name);
      execute format('revoke all on all tables in schema app_private from %I', role_name);
    end if;
  end loop;
end
$$;

grant usage on schema app_private to darshan_app;
grant select, insert, update, delete on
  app_private.users,
  app_private.sessions,
  app_private.email_verification_tokens,
  app_private.password_reset_tokens,
  app_private.auth_rate_limits
  to darshan_app;
grant usage on schema public to darshan_app;
grant select, insert, delete on public.pilgrims to darshan_app;
