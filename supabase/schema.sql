-- MedLegal AI Workspace: schema, triggers, and row-level security.
-- Safe to re-run. Paste into the Supabase SQL editor.

create schema if not exists private;

-- ---------------------------------------------------------------- tables

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text not null default '',
  role        text not null default 'staff' check (role in ('staff', 'reviewer')),
  created_at  timestamptz not null default now()
);

create table if not exists public.cases (
  id                 uuid primary key default gen_random_uuid(),
  case_code          text not null unique
                       default 'MLC-' || to_char(now(), 'YYYY') || '-' ||
                               upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  claimant_alias     text not null check (char_length(claimant_alias) between 1 and 120),
  contact_email      text not null check (char_length(contact_email) between 3 and 254),
  specialty          text not null default 'Unclassified',
  urgency            text not null default 'medium' check (urgency in ('low', 'medium', 'high')),
  raw_notes          text not null check (char_length(raw_notes) between 1 and 60000),
  structured_output  jsonb,
  status             text not null default 'pending'
                       check (status in ('pending', 'ai_drafted', 'needs_human_review', 'approved')),
  created_by         uuid default auth.uid() references public.profiles (id) on delete set null,
  assigned_reviewer  uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint approved_cases_have_output check (status <> 'approved' or structured_output is not null)
);

create table if not exists public.ai_runs (
  id                uuid primary key default gen_random_uuid(),
  case_id           uuid not null references public.cases (id),
  prompt_version    text not null,
  model             text not null,
  status            text not null
                      check (status in ('success', 'repaired', 'failed_validation', 'api_error')),
  confidence_score  numeric(4, 3),
  latency_ms        int not null,
  retry_count       int not null default 0,
  error_message     text,
  raw_response      jsonb,
  reviewed_by       uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now()
);

create index if not exists cases_created_at_idx on public.cases (created_at desc);
create index if not exists ai_runs_created_at_idx on public.ai_runs (created_at desc);
create index if not exists ai_runs_case_idx on public.ai_runs (case_id, created_at desc);

-- ------------------------------------------------------------- functions

-- SECURITY DEFINER so policies can read the caller's role without recursing
-- through the RLS policies on profiles.
create or replace function private.user_role()
returns text language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = (select auth.uid()) $$;

-- Creates a profile for each signup. Any role other than 'reviewer' becomes 'staff'.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when new.raw_user_meta_data ->> 'role' = 'reviewer' then 'reviewer' else 'staff' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;

-- Records who approved the case on the AI run that produced its output: the latest
-- passing run or, if none passed, the first low-confidence run (whose draft was saved).
create or replace function private.stamp_reviewer()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.ai_runs set reviewed_by = (select auth.uid())
  where id = (
    select id from public.ai_runs
    where case_id = new.id and confidence_score is not null
    order by case when status in ('success', 'repaired') then created_at end desc nulls last,
             created_at
    limit 1
  );
  return null;
end $$;

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated, service_role;
grant execute on function private.user_role() to authenticated, service_role;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

drop trigger if exists cases_touch_updated_at on public.cases;
create trigger cases_touch_updated_at before update on public.cases
  for each row execute function private.touch_updated_at();

drop trigger if exists cases_stamp_reviewer on public.cases;
create trigger cases_stamp_reviewer after update on public.cases
  for each row when (new.status = 'approved')
  execute function private.stamp_reviewer();

-- ------------------------------------------------------------ privileges
-- RLS decides which rows a user can touch; column grants decide which fields.
-- Nothing is granted to anon, and no signed-in user can delete anything.

revoke all on public.profiles, public.cases, public.ai_runs from anon, authenticated;

grant select on public.profiles, public.cases, public.ai_runs to authenticated;
grant insert (claimant_alias, contact_email, raw_notes, assigned_reviewer)
  on public.cases to authenticated;
grant update (structured_output, status) on public.cases to authenticated;

-- Used only by server routes, which check the caller's role first.
grant all on public.profiles, public.cases, public.ai_runs to service_role;

-- ---------------------------------------------------- row-level security

alter table public.profiles enable row level security;
alter table public.cases    enable row level security;
alter table public.ai_runs  enable row level security;

-- Profiles are read-only to users, so nobody can change their own role.
drop policy if exists "members read profiles" on public.profiles;
create policy "members read profiles" on public.profiles
  for select to authenticated using ((select private.user_role()) is not null);

drop policy if exists "members read cases" on public.cases;
create policy "members read cases" on public.cases
  for select to authenticated using ((select private.user_role()) in ('staff', 'reviewer'));

drop policy if exists "staff create cases" on public.cases;
create policy "staff create cases" on public.cases
  for insert to authenticated
  with check (
    (select private.user_role()) = 'staff'
    and created_by = (select auth.uid())
    and (
      assigned_reviewer is null
      or exists (
        select 1 from public.profiles p
        where p.id = assigned_reviewer and p.role = 'reviewer'
      )
    )
  );

drop policy if exists "reviewers edit and approve" on public.cases;
create policy "reviewers edit and approve" on public.cases
  for update to authenticated
  using ((select private.user_role()) = 'reviewer' and structured_output is not null)
  with check ((select private.user_role()) = 'reviewer' and structured_output is not null);

-- No insert/update/delete policy on ai_runs: only the server writes the audit log.
drop policy if exists "members read ai runs" on public.ai_runs;
create policy "members read ai runs" on public.ai_runs
  for select to authenticated using ((select private.user_role()) in ('staff', 'reviewer'));
