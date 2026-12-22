-- MedLegal AI Workspace: schema, triggers, and row-level security.
-- Safe to re-run, and upgrades a version 1 database in place.
-- Paste the whole file into the Supabase SQL editor.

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
  raw_notes          text check (char_length(raw_notes) between 1 and 60000),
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

-- Version 2 columns.
--   raw_notes          replaced by documents; kept only for version 1 cases
--   structured_output  Claude's original output, never edited by people
--   summary            the reviewer's working copy of structured_output.draft_summary
--   revision           goes up when reviewable content changes; used for safe concurrent edits
alter table public.cases alter column raw_notes drop not null;
alter table public.cases
  add column if not exists summary              text,
  add column if not exists current_run_id       uuid references public.ai_runs (id),
  add column if not exists due_date             date,
  add column if not exists revision             int not null default 1,
  add column if not exists documents_updated_at timestamptz not null default now(),
  add column if not exists approved_at          timestamptz,
  add column if not exists approved_by          uuid references public.profiles (id) on delete set null,
  add column if not exists crm_sent_at          timestamptz;
alter table public.ai_runs
  add column if not exists triggered_by uuid references public.profiles (id) on delete set null;

create table if not exists public.documents (
  id           uuid primary key default gen_random_uuid(),
  case_id      uuid not null references public.cases (id),
  title        text not null check (char_length(title) between 1 and 200),
  kind         text not null default 'other'
                 check (kind in ('evaluation', 'visit', 'imaging', 'procedure', 'therapy',
                                 'incident', 'correspondence', 'other')),
  position     int not null,
  page_count   int not null,
  fingerprint  text not null,  -- SHA-256 of the text, so a report can prove what was analyzed
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (case_id, position)
);

create table if not exists public.document_pages (
  document_id  uuid not null references public.documents (id),
  page_number  int not null,
  content      text not null,
  primary key (document_id, page_number)
);

-- One row per statement a reviewer must check. Rows from replaced runs are kept as history;
-- the current ones match cases.current_run_id.
--   data     details that depend on the kind, such as an event's category
--   sources  [{ document_id, page, quote, found, says? }]
--   grounded true when every quote was found word for word in the records
create table if not exists public.claims (
  id             uuid primary key default gen_random_uuid(),
  case_id        uuid not null references public.cases (id),
  run_id         uuid not null references public.ai_runs (id),
  kind           text not null check (kind in ('event', 'finding', 'contradiction', 'missing_record')),
  position       int not null,
  text           text not null check (char_length(text) between 1 and 4000),
  date_text      text,
  end_date_text  text,
  data           jsonb not null default '{}',
  sources        jsonb not null default '[]',
  grounded       boolean not null,
  original       jsonb not null,
  status         text not null default 'unreviewed'
                   check (status in ('unreviewed', 'verified', 'corrected', 'rejected')),
  note           text check (char_length(note) <= 2000),
  reviewed_by    uuid references public.profiles (id) on delete set null,
  reviewed_at    timestamptz,
  unique (run_id, position)
);

create table if not exists public.comments (
  id          uuid primary key default gen_random_uuid(),
  case_id     uuid not null references public.cases (id),
  author_id   uuid default auth.uid() references public.profiles (id) on delete set null,
  body        text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at  timestamptz not null default now()
);

create table if not exists public.activity (
  id          bigint generated always as identity primary key,
  case_id     uuid not null references public.cases (id),
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,
  detail      jsonb not null default '{}',
  created_at  timestamptz not null default clock_timestamp()
);

create table if not exists public.questions (
  id          uuid primary key default gen_random_uuid(),
  case_id     uuid not null references public.cases (id),
  asked_by    uuid references public.profiles (id) on delete set null,
  question    text not null check (char_length(question) between 1 and 1000),
  status      text not null default 'pending' check (status in ('pending', 'answered', 'failed')),
  answer      jsonb,
  error       text,
  model       text,
  latency_ms  int,
  created_at  timestamptz not null default now()
);

-- Every paid Claude call, for daily limits and cost tracking.
create table if not exists public.ai_calls (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid references public.profiles (id) on delete set null,
  case_id        uuid references public.cases (id),
  kind           text not null check (kind in ('analysis', 'question', 'draft', 'transcription')),
  model          text,
  input_tokens   int not null default 0,
  output_tokens  int not null default 0,
  created_at     timestamptz not null default now()
);

create index if not exists cases_created_at_idx on public.cases (created_at desc);
create index if not exists ai_runs_created_at_idx on public.ai_runs (created_at desc);
create index if not exists ai_runs_case_idx on public.ai_runs (case_id, created_at desc);
create index if not exists claims_case_idx on public.claims (case_id);
create index if not exists comments_case_idx on public.comments (case_id, created_at);
create index if not exists activity_case_idx on public.activity (case_id, created_at desc);
create index if not exists questions_case_idx on public.questions (case_id, created_at desc);
drop index if exists public.questions_daily_idx;
create index if not exists ai_calls_daily_idx on public.ai_calls (user_id, kind, created_at desc);

-- ------------------------------------------------------- private helpers

-- SECURITY DEFINER so policies can read the caller's role without recursing
-- through the RLS policies on profiles.
create or replace function private.user_role()
returns text language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = (select auth.uid()) $$;

create or replace function private.require_role(p_role text)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.user_role() is distinct from p_role then
    raise exception 'Only % accounts can do this.', p_role using errcode = '42501';
  end if;
end $$;

create or replace function private.require_reviewer_account(p_id uuid)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_id is not null and not exists (
    select 1 from public.profiles where id = p_id and role = 'reviewer'
  ) then
    raise exception 'The assigned person must be a reviewer.' using errcode = 'P0001';
  end if;
end $$;

create or replace function private.log_activity(p_case uuid, p_actor uuid, p_action text, p_detail jsonb default '{}')
returns void language sql security definer set search_path = ''
as $$
  insert into public.activity (case_id, actor_id, action, detail)
  values (p_case, p_actor, p_action, jsonb_strip_nulls(p_detail))
$$;

-- p_documents: [{ "title": "...", "kind": "...", "pages": ["page 1 text", ...] }]
create or replace function private.insert_documents(p_case uuid, p_documents jsonb)
returns int language plpgsql security definer set search_path = ''
as $$
declare
  doc      jsonb;
  doc_id   uuid;
  next_pos int;
  added    int := 0;
begin
  if jsonb_typeof(p_documents) is distinct from 'array' or jsonb_array_length(p_documents) = 0 then
    raise exception 'Add at least one document.' using errcode = 'P0001';
  end if;
  select coalesce(max(position), 0) into next_pos from public.documents where case_id = p_case;

  for doc in select value from jsonb_array_elements(p_documents) loop
    if jsonb_typeof(doc -> 'pages') is distinct from 'array'
       or not exists (select 1 from jsonb_array_elements_text(doc -> 'pages') p where btrim(p) <> '') then
      raise exception 'Each document needs at least one page of text.' using errcode = 'P0001';
    end if;
    next_pos := next_pos + 1;
    added := added + 1;
    insert into public.documents (case_id, title, kind, position, page_count, fingerprint, created_by)
    values (
      p_case, btrim(doc ->> 'title'), coalesce(doc ->> 'kind', 'other'), next_pos,
      jsonb_array_length(doc -> 'pages'),
      (select encode(sha256(convert_to(string_agg(p, E'\f' order by n), 'UTF8')), 'hex')
         from jsonb_array_elements_text(doc -> 'pages') with ordinality as t (p, n)),
      (select auth.uid())
    )
    returning id into doc_id;
    insert into public.document_pages (document_id, page_number, content)
    select doc_id, n, p from jsonb_array_elements_text(doc -> 'pages') with ordinality as t (p, n);
  end loop;

  if next_pos > 20 then
    raise exception 'A case can have up to 20 documents.' using errcode = 'P0001';
  end if;
  if (select sum(char_length(p.content)) from public.document_pages p
        join public.documents d on d.id = p.document_id where d.case_id = p_case) > 200000 then
    raise exception 'A case can hold up to 200,000 characters of records.' using errcode = 'P0001';
  end if;
  return added;
end $$;

-- -------------------------------------------------------------- triggers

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

-- Decides what each role may change on a case, and holds the approval lock.
-- Server routes have no auth.uid(), so only the lock applies to them.
create or replace function private.guard_case()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  allowed text[];
begin
  if (select auth.uid()) is not null then
    allowed := case private.user_role()
      when 'staff' then array['assigned_reviewer', 'due_date', 'documents_updated_at']
      when 'reviewer' then array['summary', 'status']
      else array[]::text[]
    end;
    if to_jsonb(new) - allowed is distinct from to_jsonb(old) - allowed then
      raise exception 'Your role cannot change this part of the case.' using errcode = '42501';
    end if;
    if new.status is distinct from old.status and not (
      (new.status = 'approved' and old.status in ('ai_drafted', 'needs_human_review'))
      or (new.status = 'ai_drafted' and old.status = 'approved')
    ) then
      raise exception 'That status change is not allowed.' using errcode = 'P0001';
    end if;
    if old.status = 'approved' and new.status = 'approved' and new.summary is distinct from old.summary then
      raise exception 'Reopen the case before editing an approved summary.' using errcode = 'P0001';
    end if;
  end if;

  if new.assigned_reviewer is distinct from old.assigned_reviewer then
    perform private.require_reviewer_account(new.assigned_reviewer);
  end if;

  if new.status = 'approved' and old.status <> 'approved' then
    if exists (
      select 1 from public.claims
      where run_id = new.current_run_id and status = 'unreviewed'
    ) then
      raise exception 'Every claim must be checked before the case can be approved.' using errcode = 'P0001';
    end if;
    if coalesce(btrim(new.summary), '') = '' then
      raise exception 'The summary is empty.' using errcode = 'P0001';
    end if;
    new.approved_at := clock_timestamp();
    new.approved_by := (select auth.uid());
  elsif new.status <> 'approved' then
    new.approved_at := null;
    new.approved_by := null;
    new.crm_sent_at := null;
  end if;

  if (new.status, new.summary, new.current_run_id, new.documents_updated_at)
     is distinct from (old.status, old.summary, old.current_run_id, old.documents_updated_at) then
    new.revision := old.revision + 1;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end $$;

create or replace function private.after_case_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
begin
  if new.status = 'approved' and old.status <> 'approved' then
    update public.ai_runs set reviewed_by = actor where id = new.current_run_id;
    perform private.log_activity(new.id, actor, 'approved');
  elsif actor is not null and old.status = 'approved' and new.status <> 'approved' then
    perform private.log_activity(new.id, actor, 'reopened');
  end if;
  if actor is not null and new.summary is distinct from old.summary then
    perform private.log_activity(new.id, actor, 'summary_edited');
  end if;
  if actor is not null and new.assigned_reviewer is distinct from old.assigned_reviewer then
    perform private.log_activity(new.id, actor, 'assigned', jsonb_build_object('reviewer_id', new.assigned_reviewer));
  end if;
  return null;
end $$;

-- Keeps Claude's wording recoverable and records who checked each claim.
create or replace function private.guard_claim()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  case_status text;
begin
  -- Takes a lock that conflicts with approval. Without it, a claim could be un-checked in
  -- the moment between the approval's check and its commit.
  select status into case_status from public.cases where id = new.case_id for share;
  if case_status = 'approved' then
    raise exception 'This case is approved. Reopen it to change a claim.' using errcode = 'P0001';
  end if;

  if new.status = 'corrected' then
    if (new.text, new.date_text, new.end_date_text) is not distinct from
       (old.original ->> 'text', old.original ->> 'date_text', old.original ->> 'end_date_text') then
      raise exception 'A correction has to change the claim.' using errcode = 'P0001';
    end if;
  else
    new.text := old.original ->> 'text';
    new.date_text := old.original ->> 'date_text';
    new.end_date_text := old.original ->> 'end_date_text';
  end if;

  new.note := nullif(btrim(new.note), '');
  if new.status = 'verified' and not new.grounded and new.note is null then
    raise exception 'The quote was not found in the records. Add a note saying how you verified this claim.'
      using errcode = 'P0001';
  end if;

  if new.status = 'unreviewed' then
    new.note := null;
    new.reviewed_by := null;
    new.reviewed_at := null;
  else
    new.reviewed_by := (select auth.uid());
    new.reviewed_at := clock_timestamp();
  end if;
  return new;
end $$;

create or replace function private.after_claim_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform private.log_activity(
    new.case_id, (select auth.uid()), 'claim_' || new.status,
    jsonb_build_object('claim_id', new.id, 'text', left(new.text, 200), 'note', new.note)
  );
  return null;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Version 1 triggers, replaced below.
drop trigger if exists cases_touch_updated_at on public.cases;
drop trigger if exists cases_stamp_reviewer on public.cases;
drop function if exists private.touch_updated_at();
drop function if exists private.stamp_reviewer();

drop trigger if exists cases_guard on public.cases;
create trigger cases_guard before update on public.cases
  for each row execute function private.guard_case();
drop trigger if exists cases_after_update on public.cases;
create trigger cases_after_update after update on public.cases
  for each row execute function private.after_case_update();

drop trigger if exists claims_guard on public.claims;
create trigger claims_guard before update on public.claims
  for each row execute function private.guard_claim();
drop trigger if exists claims_after_update on public.claims;
create trigger claims_after_update after update on public.claims
  for each row execute function private.after_claim_update();

-- --------------------------------------------- functions the app can call

create or replace function public.create_case(
  p_claimant_alias text, p_contact_email text, p_assigned_reviewer uuid, p_due_date date, p_documents jsonb
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  new_id uuid;
begin
  perform private.require_role('staff');
  perform private.require_reviewer_account(p_assigned_reviewer);
  insert into public.cases (claimant_alias, contact_email, assigned_reviewer, due_date)
  values (btrim(p_claimant_alias), btrim(p_contact_email), p_assigned_reviewer, p_due_date)
  returning id into new_id;
  perform private.insert_documents(new_id, p_documents);
  perform private.log_activity(new_id, (select auth.uid()), 'created',
    jsonb_build_object('documents', jsonb_array_length(p_documents)));
  return new_id;
end $$;

create or replace function public.add_documents(p_case_id uuid, p_documents jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  current_status text;
begin
  perform private.require_role('staff');
  select status into current_status from public.cases where id = p_case_id for update;
  if not found then
    raise exception 'Case not found.' using errcode = 'P0002';
  end if;
  if current_status = 'approved' then
    raise exception 'This case is approved. A reviewer must reopen it before you add documents.' using errcode = 'P0001';
  end if;
  perform private.insert_documents(p_case_id, p_documents);
  update public.cases set documents_updated_at = clock_timestamp() where id = p_case_id;
  perform private.log_activity(p_case_id, (select auth.uid()), 'documents_added',
    jsonb_build_object('documents', jsonb_array_length(p_documents)));
end $$;

-- Server only. Logs a run and applies its result in one transaction, so the case can't
-- change without an audit entry. Returns 'applied', 'logged' (nothing to apply), or
-- 'stale' (the case changed while Claude was working).
create or replace function public.apply_ai_run(
  p_case_id uuid, p_revision int, p_run jsonb, p_update jsonb, p_claims jsonb
)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  kase    public.cases;
  run_id  uuid;
  outcome text;
begin
  select * into strict kase from public.cases where id = p_case_id for update;
  outcome := case
    when p_update is null then 'logged'
    when kase.revision <> p_revision then 'stale'
    else 'applied'
  end;

  insert into public.ai_runs (case_id, prompt_version, model, status, confidence_score, latency_ms,
                              retry_count, error_message, raw_response, triggered_by, created_at)
  values (
    p_case_id, p_run ->> 'prompt_version', p_run ->> 'model', p_run ->> 'status',
    (p_run ->> 'confidence_score')::numeric, (p_run ->> 'latency_ms')::int, (p_run ->> 'retry_count')::int,
    p_run ->> 'error_message',
    -- Keeps the old summary recoverable when a new draft replaces it.
    (p_run -> 'raw_response') || case
      when outcome = 'applied' and p_update ? 'structured_output' and kase.summary is not null
      then jsonb_build_object('replaced_summary', kase.summary) else '{}'::jsonb end,
    (p_run ->> 'triggered_by')::uuid, clock_timestamp()
  )
  returning id into run_id;

  if outcome = 'applied' then
    if p_update ? 'structured_output' then
      insert into public.claims (case_id, run_id, kind, position, text, date_text, end_date_text,
                                 data, sources, grounded, original)
      select p_case_id, run_id, c ->> 'kind', n, c ->> 'text', c ->> 'date_text', c ->> 'end_date_text',
             c -> 'data', c -> 'sources', (c ->> 'grounded')::boolean,
             jsonb_build_object('text', c ->> 'text', 'date_text', c ->> 'date_text',
                                'end_date_text', c ->> 'end_date_text')
      from jsonb_array_elements(p_claims) with ordinality as t (c, n);

      update public.cases set
        status = p_update ->> 'status',
        structured_output = p_update -> 'structured_output',
        summary = p_update -> 'structured_output' ->> 'draft_summary',
        specialty = p_update -> 'structured_output' ->> 'specialty',
        urgency = p_update -> 'structured_output' ->> 'urgency',
        current_run_id = run_id
      where id = p_case_id;
    else
      update public.cases set status = p_update ->> 'status' where id = p_case_id;
    end if;
  end if;

  perform private.log_activity(p_case_id, (p_run ->> 'triggered_by')::uuid, 'analysis_' || (p_run ->> 'status'),
    jsonb_build_object('run_id', run_id, 'outcome', outcome));
  return outcome;
end $$;

-- Server only.
create or replace function public.mark_crm_sent(p_case_id uuid, p_actor uuid, p_key text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.cases set crm_sent_at = clock_timestamp() where id = p_case_id and status = 'approved';
  perform private.log_activity(p_case_id, p_actor, 'crm_sent', jsonb_build_object('idempotency_key', p_key));
end $$;

-- Server only. Records a paid Claude call before it is made, so parallel requests can't get
-- past the daily limit. Returns null when the limit is used up.
create or replace function public.reserve_ai_call(p_user uuid, p_case_id uuid, p_kind text, p_daily_limit int)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('ai_call:' || p_user::text));
  if (select count(*) from public.ai_calls
        where user_id = p_user and kind = p_kind and created_at > now() - interval '24 hours') >= p_daily_limit then
    return null;
  end if;
  insert into public.ai_calls (user_id, case_id, kind) values (p_user, p_case_id, p_kind) returning id into new_id;
  return new_id;
end $$;

drop function if exists public.start_question(uuid, uuid, text, int);

-- Runs as the caller, so RLS applies. Simulated runs and their claims are left out.
create or replace function public.workspace_insights()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  with runs as (select * from public.ai_runs where model <> 'simulated'),
  checked as (
    select c.* from public.claims c join runs r on r.id = c.run_id where c.status <> 'unreviewed'
  )
  select jsonb_build_object(
    'cases', (select coalesce(jsonb_object_agg(status, n), '{}') from
      (select status, count(*) n from public.cases group by status) s),
    'runs', (select coalesce(jsonb_object_agg(status, n), '{}') from
      (select status, count(*) n from runs group by status) s),
    'claims', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'status', status, 'n', n)), '[]') from
      (select kind, status, count(*) n from checked group by kind, status) s),
    'claims_total', (select count(*) from public.claims c join runs r on r.id = c.run_id),
    'claims_grounded', (select count(*) from public.claims c join runs r on r.id = c.run_id where c.grounded),
    'ungrounded_checked', (select count(*) from checked where not grounded),
    'ungrounded_caught', (select count(*) from checked where not grounded and status in ('corrected', 'rejected')),
    'avg_confidence', (select avg(r.confidence_score) from runs r
      where exists (select 1 from checked c where c.run_id = r.id)),
    'median_latency_ms', (select percentile_cont(0.5) within group (order by latency_ms) from runs where status <> 'api_error'),
    'median_hours_to_approval', (select percentile_cont(0.5) within group
      (order by extract(epoch from approved_at - created_at) / 3600) from public.cases where approved_at is not null)
  )
$$;

-- One row per case with everything the home page, table, and board need.
create or replace view public.case_overview with (security_invoker = true) as
select
  c.id, c.case_code, c.claimant_alias, c.specialty, c.urgency, c.status, c.due_date,
  c.assigned_reviewer, c.created_at, c.updated_at, c.approved_at, c.crm_sent_at,
  coalesce(nullif(p.full_name, ''), p.email) as reviewer_name,
  c.structured_output is not null as has_output,
  (select count(*) from public.documents d where d.case_id = c.id)::int as document_count,
  (select count(*) from public.claims k where k.run_id = c.current_run_id)::int as claims_total,
  (select count(*) from public.claims k where k.run_id = c.current_run_id and k.status <> 'unreviewed')::int
    as claims_reviewed,
  (r.created_at is not null and c.documents_updated_at > r.created_at) as has_new_documents
from public.cases c
left join public.profiles p on p.id = c.assigned_reviewer
left join public.ai_runs r on r.id = c.current_run_id;

-- ------------------------------------------- upgrade version 1 cases

insert into public.documents (case_id, title, kind, position, page_count, fingerprint, created_by, created_at)
select c.id, 'Case notes', 'other', 1, 1,
       encode(sha256(convert_to(c.raw_notes, 'UTF8')), 'hex'), c.created_by, c.created_at
from public.cases c
where c.raw_notes is not null and not exists (select 1 from public.documents d where d.case_id = c.id);

insert into public.document_pages (document_id, page_number, content)
select d.id, 1, c.raw_notes
from public.documents d join public.cases c on c.id = d.case_id
where c.raw_notes is not null and d.position = 1
on conflict do nothing;

update public.cases c set
  summary = c.structured_output ->> 'draft_summary',
  documents_updated_at = c.created_at,
  approved_at = case when c.status = 'approved' then c.updated_at end,
  current_run_id = (
    select r.id from public.ai_runs r
    where r.case_id = c.id and r.confidence_score is not null
    order by (r.status in ('success', 'repaired')) desc, r.created_at desc limit 1
  )
where c.structured_output is not null and c.summary is null;

with v1 as (
  select c.id, c.current_run_id, c.structured_output o, d.id as doc_id,
         lower(regexp_replace(c.raw_notes, '\s+', ' ', 'g')) as notes
  from public.cases c join public.documents d on d.case_id = c.id and d.position = 1
  where c.current_run_id is not null and c.raw_notes is not null
    and not (c.structured_output ? 'contradictions')
    and not exists (select 1 from public.claims k where k.case_id = c.id)
),
items as (
  select v1.*, 'event' as kind, 1 as part, n, e ->> 'event' as text, e ->> 'date' as date_text,
         e ->> 'source_note' as quote
  from v1, jsonb_array_elements(o -> 'timeline') with ordinality as t (e, n)
  union all
  select v1.*, 'finding', 2, n, e, null, null
  from v1, jsonb_array_elements_text(o -> 'key_findings') with ordinality as t (e, n)
  union all
  select v1.*, 'missing_record', 3, n, e, null, null
  from v1, jsonb_array_elements_text(o -> 'missing_records') with ordinality as t (e, n)
),
graded as (
  select *, coalesce(quote <> '' and
    position(lower(regexp_replace(btrim(quote), '\s+', ' ', 'g')) in notes) > 0, false) as found
  from items
)
insert into public.claims (case_id, run_id, kind, position, text, date_text, sources, grounded, original)
select id, current_run_id, kind, row_number() over (partition by id order by part, n), text, date_text,
       case when coalesce(quote, '') = '' then '[]'::jsonb else jsonb_build_array(
         jsonb_build_object('document_id', doc_id, 'page', 1, 'quote', quote, 'found', found)) end,
       found, jsonb_build_object('text', text, 'date_text', date_text, 'end_date_text', null)
from graded;

-- ------------------------------------------------------------ privileges
-- RLS decides which rows a user can touch; column grants decide which fields.
-- Nothing is granted to anon, and no signed-in user can delete anything.

revoke all on public.profiles, public.cases, public.ai_runs, public.documents, public.document_pages,
  public.claims, public.comments, public.activity, public.questions, public.ai_calls, public.case_overview
  from anon, authenticated;

grant select on public.profiles, public.cases, public.ai_runs, public.documents, public.document_pages,
  public.claims, public.comments, public.activity, public.questions, public.ai_calls, public.case_overview
  to authenticated;
grant update (summary, status, assigned_reviewer, due_date) on public.cases to authenticated;
grant update (status, text, date_text, end_date_text, note) on public.claims to authenticated;
grant insert (case_id, body) on public.comments to authenticated;

-- Used only by server routes, which check the caller's role first.
grant all on public.profiles, public.cases, public.ai_runs, public.documents, public.document_pages,
  public.claims, public.comments, public.activity, public.questions, public.ai_calls, public.case_overview
  to service_role;

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated, service_role;
grant execute on function private.user_role() to authenticated, service_role;

revoke all on function
  public.create_case(text, text, uuid, date, jsonb), public.add_documents(uuid, jsonb),
  public.apply_ai_run(uuid, int, jsonb, jsonb, jsonb), public.mark_crm_sent(uuid, uuid, text),
  public.reserve_ai_call(uuid, uuid, text, int), public.workspace_insights()
  from public, anon, authenticated;
grant execute on function
  public.create_case(text, text, uuid, date, jsonb), public.add_documents(uuid, jsonb),
  public.workspace_insights()
  to authenticated;
grant execute on function
  public.apply_ai_run(uuid, int, jsonb, jsonb, jsonb), public.mark_crm_sent(uuid, uuid, text),
  public.reserve_ai_call(uuid, uuid, text, int)
  to service_role;

-- ---------------------------------------------------- row-level security

alter table public.profiles       enable row level security;
alter table public.cases          enable row level security;
alter table public.ai_runs        enable row level security;
alter table public.documents      enable row level security;
alter table public.document_pages enable row level security;
alter table public.claims         enable row level security;
alter table public.comments       enable row level security;
alter table public.activity       enable row level security;
alter table public.questions      enable row level security;
alter table public.ai_calls       enable row level security;

-- Everyone with a profile can read everything. Profiles, runs, documents, activity, and
-- questions have no write policy: they change only through the functions above.
do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'cases', 'ai_runs', 'documents', 'document_pages',
                           'claims', 'comments', 'activity', 'questions', 'ai_calls'] loop
    execute format('drop policy if exists "members read" on public.%I', t);
    execute format('create policy "members read" on public.%I for select to authenticated
                    using ((select private.user_role()) is not null)', t);
  end loop;
end $$;

-- Version 1 policies, replaced here.
drop policy if exists "members read profiles" on public.profiles;
drop policy if exists "members read cases" on public.cases;
drop policy if exists "members read ai runs" on public.ai_runs;
drop policy if exists "staff create cases" on public.cases;

-- private.guard_case() limits which fields each role can change.
drop policy if exists "staff assign cases" on public.cases;
create policy "staff assign cases" on public.cases
  for update to authenticated
  using ((select private.user_role()) = 'staff')
  with check ((select private.user_role()) = 'staff');

drop policy if exists "reviewers edit and approve" on public.cases;
create policy "reviewers edit and approve" on public.cases
  for update to authenticated
  using ((select private.user_role()) = 'reviewer' and structured_output is not null)
  with check ((select private.user_role()) = 'reviewer' and structured_output is not null);

-- Only claims from the current run, and only until the case is approved.
drop policy if exists "reviewers check claims" on public.claims;
create policy "reviewers check claims" on public.claims
  for update to authenticated
  using (
    (select private.user_role()) = 'reviewer'
    and exists (
      select 1 from public.cases c
      where c.id = case_id and c.current_run_id = run_id and c.status <> 'approved'
    )
  )
  with check ((select private.user_role()) = 'reviewer');

drop policy if exists "members comment" on public.comments;
create policy "members comment" on public.comments
  for insert to authenticated
  with check ((select private.user_role()) is not null and author_id = (select auth.uid()));
