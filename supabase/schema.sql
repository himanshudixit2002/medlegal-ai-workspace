-- MedLegal AI Workspace: schema, triggers, and row-level security.
-- Safe to re-run, and upgrades a version 1 or 2 database in place.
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

-- ------------------------------------------------------ version 3 tables

-- Reusable instructions that a team adds to the analysis prompt.
create table if not exists public.playbooks (
  id            uuid primary key default gen_random_uuid(),
  name          text not null unique check (char_length(btrim(name)) between 1 and 80),
  instructions  text not null check (char_length(btrim(instructions)) between 1 and 2000),
  created_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);

insert into public.playbooks (name, instructions, created_by) values
  ('Workers'' compensation', 'Focus on how the injury happened at work, work restrictions and capacity over time, maximum medical improvement, and conditions that existed before the injury.', null),
  ('Personal injury', 'Focus on mechanism of injury, first complaints and when they were made, gaps in treatment, prior similar complaints, and every billed service.', null),
  ('Independent medical exam', 'Focus on objective findings compared with reported symptoms, test validity, prior history, and each provider''s opinion on causation and restrictions.', null),
  ('Medical malpractice', 'Focus on the sequence of clinical decisions, delays between symptoms, tests, and treatment, informed consent, and records that appear incomplete.', null)
on conflict (name) do nothing;

alter table public.cases
  add column if not exists incident_date  date,
  add column if not exists playbook_id    uuid references public.playbooks (id) on delete set null;

--   excluded_pages  duplicate or misfiled pages that Claude should not see
--   origin          'transcription' means Claude read the text from a scan or photo
alter table public.documents
  add column if not exists document_date   date,
  add column if not exists provider        text check (char_length(provider) <= 200),
  add column if not exists excluded_pages  int[] not null default '{}',
  add column if not exists origin          text not null default 'upload'
    check (origin in ('upload', 'paste', 'transcription', 'sample'));

alter table public.documents drop constraint if exists documents_kind_check;
alter table public.documents add constraint documents_kind_check check (kind in (
  'evaluation', 'visit', 'imaging', 'procedure', 'therapy', 'incident', 'billing', 'correspondence', 'other'));

alter table public.document_pages
  add column if not exists search tsvector generated always as (to_tsvector('english', content)) stored;
create index if not exists document_pages_search_idx on public.document_pages using gin (search);

--   origin  'reviewer' marks a fact that Claude missed and a person added
alter table public.claims
  add column if not exists origin    text not null default 'ai' check (origin in ('ai', 'reviewer')),
  add column if not exists added_by  uuid references public.profiles (id) on delete set null;
alter table public.claims drop constraint if exists claims_kind_check;
alter table public.claims add constraint claims_kind_check check (kind in (
  'event', 'finding', 'contradiction', 'missing_record', 'diagnosis', 'medication', 'work_status', 'bill'));

alter table public.comments
  add column if not exists mentions uuid[] not null default '{}' check (cardinality(mentions) <= 10);

--   source_key  set when the app suggested the task, so it isn't suggested twice
create table if not exists public.tasks (
  id            uuid primary key default gen_random_uuid(),
  case_id       uuid not null references public.cases (id),
  kind          text not null default 'task' check (kind in ('task', 'deadline')),
  title         text not null check (char_length(btrim(title)) between 1 and 300),
  due_date      date,
  assignee_id   uuid references public.profiles (id) on delete set null,
  status        text not null default 'open' check (status in ('open', 'done', 'dismissed')),
  source_key    text check (char_length(source_key) <= 300),
  created_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  completed_by  uuid references public.profiles (id) on delete set null,
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  unique (case_id, source_key)
);

create table if not exists public.record_requests (
  id              uuid primary key default gen_random_uuid(),
  case_id         uuid not null references public.cases (id),
  record_name     text not null check (char_length(btrim(record_name)) between 1 and 300),
  recipient       text not null default '' check (char_length(recipient) <= 300),
  letter          text not null check (char_length(letter) between 1 and 10000),
  status          text not null default 'draft' check (status in ('draft', 'sent', 'received', 'unavailable')),
  sent_on         date,
  follow_up_on    date,
  created_by      uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (case_id, record_name)
);

create table if not exists public.drafts (
  id          uuid primary key default gen_random_uuid(),
  case_id     uuid not null references public.cases (id),
  kind        text not null check (kind in ('demand_letter', 'examiner_letter', 'deposition_outline', 'case_memo')),
  title       text not null check (char_length(btrim(title)) between 1 and 200),
  body        text not null check (char_length(body) between 1 and 60000),
  version     int not null default 1,
  run_id      uuid references public.ai_runs (id),
  model       text,
  created_by  uuid references public.profiles (id) on delete set null,
  updated_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.draft_versions (
  draft_id    uuid not null references public.drafts (id),
  version     int not null,
  body        text not null,
  saved_by    uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null,
  primary key (draft_id, version)
);

-- Read-only report links. Only a hash of the token is stored, so the database can't leak links.
create table if not exists public.shares (
  id              uuid primary key default gen_random_uuid(),
  case_id         uuid not null references public.cases (id),
  token_hash      text not null unique,
  expires_at      timestamptz not null,
  revoked_at      timestamptz,
  view_count      int not null default 0,
  last_viewed_at  timestamptz,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now()
);

create table if not exists public.notifications (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  case_id     uuid references public.cases (id),
  actor_id    uuid references public.profiles (id) on delete set null,
  kind        text not null,
  body        text not null default '',
  read_at     timestamptz,
  created_at  timestamptz not null default clock_timestamp()
);

create index if not exists tasks_case_idx on public.tasks (case_id);
create index if not exists tasks_open_idx on public.tasks (due_date) where status = 'open';
create index if not exists record_requests_case_idx on public.record_requests (case_id);
create index if not exists drafts_case_idx on public.drafts (case_id, created_at desc);
create index if not exists shares_case_idx on public.shares (case_id);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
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

-- People aren't notified about their own actions.
create or replace function private.notify(p_user uuid, p_case uuid, p_actor uuid, p_kind text, p_body text default '')
returns void language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, case_id, actor_id, kind, body)
  select p_user, p_case, p_actor, p_kind, left(p_body, 300)
  where p_user is not null and p_user is distinct from p_actor
$$;

-- p_documents: [{ "title", "kind", "date", "provider", "origin", "pages": ["page 1 text", ...] }]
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
    insert into public.documents (case_id, title, kind, document_date, provider, origin, position, page_count, fingerprint, created_by)
    values (
      p_case, btrim(doc ->> 'title'), coalesce(doc ->> 'kind', 'other'), (doc ->> 'date')::date,
      nullif(btrim(doc ->> 'provider'), ''), coalesce(doc ->> 'origin', 'upload'), next_pos,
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
      when 'staff' then array['assigned_reviewer', 'due_date', 'documents_updated_at', 'incident_date', 'playbook_id']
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
    perform private.notify(new.created_by, new.id, actor, 'approved');
  elsif actor is not null and old.status = 'approved' and new.status <> 'approved' then
    perform private.log_activity(new.id, actor, 'reopened');
    perform private.notify(new.created_by, new.id, actor, 'reopened');
  end if;
  if actor is not null and new.summary is distinct from old.summary then
    perform private.log_activity(new.id, actor, 'summary_edited');
  end if;
  if actor is not null and new.assigned_reviewer is distinct from old.assigned_reviewer then
    perform private.log_activity(new.id, actor, 'assigned', jsonb_build_object('reviewer_id', new.assigned_reviewer));
    perform private.notify(new.assigned_reviewer, new.id, actor, 'assigned');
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
    if (new.text, new.date_text, new.end_date_text, new.data) is not distinct from
       (old.original ->> 'text', old.original ->> 'date_text', old.original ->> 'end_date_text',
        coalesce(old.original -> 'data', old.data)) then
      raise exception 'A correction has to change the claim.' using errcode = 'P0001';
    end if;
  else
    new.text := old.original ->> 'text';
    new.date_text := old.original ->> 'date_text';
    new.end_date_text := old.original ->> 'end_date_text';
    -- Claims from before version 3 have no original data, and theirs could not be edited.
    new.data := coalesce(old.original -> 'data', old.data);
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

create or replace function private.after_comment()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform private.notify(p.id, new.case_id, new.author_id, 'mentioned', new.body)
  from public.profiles p where p.id = any (new.mentions);
  return null;
end $$;

create or replace function private.guard_task()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.completed_by := case when new.status = 'open' then null else (select auth.uid()) end;
    new.completed_at := case when new.status = 'open' then null else clock_timestamp() end;
  end if;
  return new;
end $$;

create or replace function private.after_task()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  is_new boolean := tg_op = 'INSERT';
begin
  if is_new then
    perform private.log_activity(new.case_id, actor, 'task_added', jsonb_build_object('text', new.title));
  elsif new.status is distinct from old.status then
    perform private.log_activity(new.case_id, actor, 'task_' || new.status, jsonb_build_object('text', new.title));
  end if;
  if new.assignee_id is not null and (is_new or new.assignee_id is distinct from old.assignee_id) then
    perform private.notify(new.assignee_id, new.case_id, actor, 'task_assigned', new.title);
  end if;
  return null;
end $$;

-- Sending a request sets its dates, so follow-ups can't be forgotten.
create or replace function private.guard_request()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'sent' and old.status is distinct from 'sent' then
    new.sent_on := coalesce(new.sent_on, current_date);
    new.follow_up_on := coalesce(new.follow_up_on, current_date + 14);
  end if;
  if new.status is distinct from old.status then
    perform private.log_activity(new.case_id, (select auth.uid()), 'request_' || new.status,
      jsonb_build_object('text', new.record_name));
  end if;
  return new;
end $$;

create or replace function private.guard_draft()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.body is distinct from old.body then
    insert into public.draft_versions (draft_id, version, body, saved_by, created_at)
    values (old.id, old.version, old.body, coalesce(old.updated_by, old.created_by), old.updated_at);
    new.version := old.version + 1;
  end if;
  new.updated_by := (select auth.uid());
  new.updated_at := clock_timestamp();
  return new;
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

drop trigger if exists comments_after_insert on public.comments;
create trigger comments_after_insert after insert on public.comments
  for each row when (cardinality(new.mentions) > 0) execute function private.after_comment();
drop trigger if exists tasks_guard on public.tasks;
create trigger tasks_guard before update on public.tasks
  for each row execute function private.guard_task();
drop trigger if exists tasks_after_change on public.tasks;
create trigger tasks_after_change after insert or update on public.tasks
  for each row execute function private.after_task();
drop trigger if exists requests_guard on public.record_requests;
create trigger requests_guard before update on public.record_requests
  for each row execute function private.guard_request();
drop trigger if exists drafts_guard on public.drafts;
create trigger drafts_guard before update on public.drafts
  for each row execute function private.guard_draft();

-- --------------------------------------------- functions the app can call

drop function if exists public.create_case(text, text, uuid, date, jsonb);
create or replace function public.create_case(
  p_claimant_alias text, p_contact_email text, p_assigned_reviewer uuid, p_due_date date, p_documents jsonb,
  p_playbook_id uuid default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  new_id uuid;
begin
  perform private.require_role('staff');
  perform private.require_reviewer_account(p_assigned_reviewer);
  insert into public.cases (claimant_alias, contact_email, assigned_reviewer, due_date, playbook_id)
  values (btrim(p_claimant_alias), btrim(p_contact_email), p_assigned_reviewer, p_due_date, p_playbook_id)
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

-- Changes a document's details. Leaving pages out changes what Claude sees, so it counts as
-- a change to the case's documents.
create or replace function public.update_document(
  p_document_id uuid, p_title text, p_kind text, p_date date, p_provider text, p_excluded_pages int[]
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  doc       public.documents;
  excluded  int[];
begin
  perform private.require_role('staff');
  select * into doc from public.documents where id = p_document_id;
  if not found then
    raise exception 'Document not found.' using errcode = 'P0002';
  end if;
  select coalesce(array_agg(distinct page order by page), '{}') into excluded
  from unnest(p_excluded_pages) page where page between 1 and doc.page_count;

  if excluded is distinct from doc.excluded_pages then
    if (select status from public.cases where id = doc.case_id for update) = 'approved' then
      raise exception 'This case is approved. A reviewer must reopen it before you change its documents.' using errcode = 'P0001';
    end if;
  end if;
  update public.documents set
    title = btrim(p_title), kind = p_kind, document_date = p_date,
    provider = nullif(btrim(p_provider), ''), excluded_pages = excluded
  where id = p_document_id;

  if excluded is distinct from doc.excluded_pages then
    if not exists (
      select 1 from public.documents d join public.document_pages p on p.document_id = d.id
      where d.case_id = doc.case_id and btrim(p.content) <> '' and not p.page_number = any (d.excluded_pages)
    ) then
      raise exception 'At least one page has to stay in the analysis.' using errcode = 'P0001';
    end if;
    update public.cases set documents_updated_at = clock_timestamp() where id = doc.case_id;
    perform private.log_activity(doc.case_id, (select auth.uid()), 'pages_excluded',
      jsonb_build_object('text', btrim(p_title), 'pages', cardinality(excluded)));
  end if;
end $$;

-- Lets a reviewer add a fact Claude missed. The quote must be on the page.
create or replace function public.add_claim(
  p_case_id uuid, p_kind text, p_text text, p_date_text text, p_data jsonb,
  p_document_id uuid, p_page int, p_quote text
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  kase    public.cases;
  new_id  uuid;
begin
  perform private.require_role('reviewer');
  select * into kase from public.cases where id = p_case_id for update;
  if kase.current_run_id is null then
    raise exception 'Run the analysis before adding claims.' using errcode = 'P0001';
  end if;
  if kase.status = 'approved' then
    raise exception 'This case is approved. Reopen it to add a claim.' using errcode = 'P0001';
  end if;
  if p_kind = 'contradiction' then
    raise exception 'A contradiction needs two sources, so it can''t be added this way.' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_quote, ''))) < 3 or not exists (
    select 1 from public.document_pages p join public.documents d on d.id = p.document_id
    where d.id = p_document_id and d.case_id = p_case_id and p.page_number = p_page
      and position(p_quote in p.content) > 0
  ) then
    raise exception 'Select the supporting text on a page of this case.' using errcode = 'P0001';
  end if;

  insert into public.claims (case_id, run_id, kind, position, text, date_text, data, sources, grounded, original,
                             status, origin, added_by, reviewed_by, reviewed_at)
  select p_case_id, kase.current_run_id, p_kind, coalesce(max(position), 0) + 1, btrim(p_text), p_date_text, p_data,
         jsonb_build_array(jsonb_build_object('document_id', p_document_id, 'page', p_page, 'quote', p_quote, 'found', true)),
         true,
         jsonb_build_object('text', btrim(p_text), 'date_text', p_date_text, 'end_date_text', null, 'data', p_data),
         'verified', 'reviewer', (select auth.uid()), (select auth.uid()), clock_timestamp()
  from public.claims where run_id = kase.current_run_id
  returning id into new_id;
  perform private.log_activity(p_case_id, (select auth.uid()), 'claim_added',
    jsonb_build_object('claim_id', new_id, 'text', left(btrim(p_text), 200)));
  return new_id;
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
                                'end_date_text', c ->> 'end_date_text', 'data', c -> 'data')
      from jsonb_array_elements(p_claims) with ordinality as t (c, n);

      update public.cases set
        status = p_update ->> 'status',
        structured_output = p_update -> 'structured_output',
        summary = p_update -> 'structured_output' ->> 'draft_summary',
        specialty = p_update -> 'structured_output' ->> 'specialty',
        urgency = p_update -> 'structured_output' ->> 'urgency',
        -- A date that staff entered wins over Claude's.
        incident_date = coalesce(incident_date, (p_update ->> 'incident_date')::date),
        current_run_id = run_id
      where id = p_case_id;
      perform private.notify(kase.assigned_reviewer, p_case_id, (p_run ->> 'triggered_by')::uuid, 'ready_for_review');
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

create or replace function public.create_share(p_case_id uuid, p_token_hash text, p_days int)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  new_id uuid;
begin
  if private.user_role() is null then
    raise exception 'Sign in to share a report.' using errcode = '42501';
  end if;
  if (select status from public.cases where id = p_case_id) is distinct from 'approved' then
    raise exception 'Only approved cases can be shared.' using errcode = 'P0001';
  end if;
  if p_days not between 1 and 30 then
    raise exception 'A link can last from 1 to 30 days.' using errcode = 'P0001';
  end if;
  insert into public.shares (case_id, token_hash, expires_at, created_by)
  values (p_case_id, p_token_hash, now() + make_interval(days => p_days), (select auth.uid()))
  returning id into new_id;
  perform private.log_activity(p_case_id, (select auth.uid()), 'share_created', jsonb_build_object('days', p_days));
  return new_id;
end $$;

create or replace function public.revoke_share(p_share_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  shared_case uuid;
begin
  if private.user_role() is null then
    raise exception 'Sign in to manage links.' using errcode = '42501';
  end if;
  update public.shares set revoked_at = now() where id = p_share_id and revoked_at is null
  returning case_id into shared_case;
  if shared_case is not null then
    perform private.log_activity(shared_case, (select auth.uid()), 'share_revoked');
  end if;
end $$;

-- Server only. Returns the case for a working link and records the visit. A link stops
-- working if it expires, is revoked, or the case is reopened.
create or replace function public.open_share(p_token_hash text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  shared_case uuid;
begin
  update public.shares s set view_count = view_count + 1, last_viewed_at = now()
  from public.cases c
  where s.token_hash = p_token_hash and s.revoked_at is null and s.expires_at > now()
    and c.id = s.case_id and c.status = 'approved'
  returning s.case_id into shared_case;
  if shared_case is not null then
    perform private.log_activity(shared_case, null, 'share_viewed');
  end if;
  return shared_case;
end $$;

-- Searches every page of every case. Runs as the caller, so RLS applies.
create or replace function public.search_records(p_query text, p_limit int default 20)
returns table (case_id uuid, case_code text, claimant_alias text, document_id uuid, title text, page int, excerpt text)
language sql stable security invoker set search_path = ''
as $$
  select c.id, c.case_code, c.claimant_alias, d.id, d.title, p.page_number,
         ts_headline('english', p.content, q, 'StartSel=[[, StopSel=]], MaxWords=22, MinWords=10, MaxFragments=1')
  from websearch_to_tsquery('english', p_query) q
  join public.document_pages p on p.search @@ q
  join public.documents d on d.id = p.document_id
  join public.cases c on c.id = d.case_id
  order by ts_rank(p.search, q) desc, c.created_at desc
  limit least(p_limit, 50)
$$;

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
      (order by extract(epoch from approved_at - created_at) / 3600) from public.cases where approved_at is not null),
    'added_by_people', (select count(*) from checked where origin = 'reviewer'),
    'usage', (select coalesce(jsonb_agg(jsonb_build_object(
        'kind', kind, 'model', model, 'calls', calls, 'input', input, 'output', output)), '[]') from
      (select kind, model, count(*) calls, sum(input_tokens) input, sum(output_tokens) output
         from public.ai_calls group by kind, model) u)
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
  (r.created_at is not null and c.documents_updated_at > r.created_at) as has_new_documents,
  c.created_by, c.incident_date,
  (select count(*) from public.tasks t where t.case_id = c.id and t.status = 'open')::int as open_tasks,
  (select min(t.due_date) from public.tasks t
    where t.case_id = c.id and t.status = 'open' and t.kind = 'deadline') as next_deadline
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
  public.claims, public.comments, public.activity, public.questions, public.ai_calls, public.case_overview,
  public.playbooks, public.tasks, public.record_requests, public.drafts, public.draft_versions, public.shares, public.notifications
  from anon, authenticated;

grant select on public.profiles, public.cases, public.ai_runs, public.documents, public.document_pages,
  public.claims, public.comments, public.activity, public.questions, public.ai_calls, public.case_overview,
  public.playbooks, public.tasks, public.record_requests, public.drafts, public.draft_versions, public.notifications
  to authenticated;
grant select (id, case_id, expires_at, revoked_at, view_count, last_viewed_at, created_by, created_at)
  on public.shares to authenticated;  -- Not token_hash.
grant update (summary, status, assigned_reviewer, due_date, incident_date, playbook_id) on public.cases to authenticated;
grant update (status, text, date_text, end_date_text, data, note) on public.claims to authenticated;
grant insert (case_id, body, mentions) on public.comments to authenticated;
grant insert (name, instructions), update (name, instructions) on public.playbooks to authenticated;
grant insert (case_id, kind, title, due_date, assignee_id, source_key),
      update (kind, title, due_date, assignee_id, status) on public.tasks to authenticated;
grant insert (case_id, record_name, recipient, letter),
      update (recipient, letter, status, sent_on, follow_up_on) on public.record_requests to authenticated;
grant update (title, body) on public.drafts to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Used only by server routes, which check the caller's role first.
grant all on public.profiles, public.cases, public.ai_runs, public.documents, public.document_pages,
  public.claims, public.comments, public.activity, public.questions, public.ai_calls, public.case_overview,
  public.playbooks, public.tasks, public.record_requests, public.drafts, public.draft_versions, public.shares, public.notifications
  to service_role;

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated, service_role;
grant execute on function private.user_role() to authenticated, service_role;

revoke all on function
  public.create_case(text, text, uuid, date, jsonb, uuid), public.add_documents(uuid, jsonb),
  public.update_document(uuid, text, text, date, text, int[]),
  public.add_claim(uuid, text, text, text, jsonb, uuid, int, text),
  public.create_share(uuid, text, int), public.revoke_share(uuid), public.open_share(text),
  public.search_records(text, int),
  public.apply_ai_run(uuid, int, jsonb, jsonb, jsonb), public.mark_crm_sent(uuid, uuid, text),
  public.reserve_ai_call(uuid, uuid, text, int), public.workspace_insights()
  from public, anon, authenticated;
grant execute on function
  public.create_case(text, text, uuid, date, jsonb, uuid), public.add_documents(uuid, jsonb),
  public.update_document(uuid, text, text, date, text, int[]),
  public.add_claim(uuid, text, text, text, jsonb, uuid, int, text),
  public.create_share(uuid, text, int), public.revoke_share(uuid),
  public.search_records(text, int), public.workspace_insights()
  to authenticated;
grant execute on function
  public.apply_ai_run(uuid, int, jsonb, jsonb, jsonb), public.mark_crm_sent(uuid, uuid, text),
  public.reserve_ai_call(uuid, uuid, text, int), public.open_share(text)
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
alter table public.ai_calls        enable row level security;
alter table public.playbooks       enable row level security;
alter table public.tasks           enable row level security;
alter table public.record_requests enable row level security;
alter table public.drafts          enable row level security;
alter table public.draft_versions  enable row level security;
alter table public.shares          enable row level security;
alter table public.notifications   enable row level security;

-- Everyone with a profile can read everything. Profiles, runs, documents, activity, and
-- questions have no write policy: they change only through the functions above.
do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'cases', 'ai_runs', 'documents', 'document_pages',
                           'claims', 'comments', 'activity', 'questions', 'ai_calls', 'playbooks', 'tasks',
                           'record_requests', 'drafts', 'draft_versions', 'shares'] loop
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

drop policy if exists "staff add playbooks" on public.playbooks;
create policy "staff add playbooks" on public.playbooks
  for insert to authenticated with check ((select private.user_role()) = 'staff');
drop policy if exists "staff edit playbooks" on public.playbooks;
create policy "staff edit playbooks" on public.playbooks
  for update to authenticated
  using ((select private.user_role()) = 'staff') with check ((select private.user_role()) = 'staff');

drop policy if exists "members add tasks" on public.tasks;
create policy "members add tasks" on public.tasks
  for insert to authenticated
  with check ((select private.user_role()) is not null and created_by = (select auth.uid()));
drop policy if exists "members update tasks" on public.tasks;
create policy "members update tasks" on public.tasks
  for update to authenticated
  using ((select private.user_role()) is not null) with check ((select private.user_role()) is not null);

drop policy if exists "staff add requests" on public.record_requests;
create policy "staff add requests" on public.record_requests
  for insert to authenticated
  with check ((select private.user_role()) = 'staff' and created_by = (select auth.uid()));
drop policy if exists "staff update requests" on public.record_requests;
create policy "staff update requests" on public.record_requests
  for update to authenticated
  using ((select private.user_role()) = 'staff') with check ((select private.user_role()) = 'staff');

drop policy if exists "members edit drafts" on public.drafts;
create policy "members edit drafts" on public.drafts
  for update to authenticated
  using ((select private.user_role()) is not null) with check ((select private.user_role()) is not null);

-- Notifications are private to the person they are for.
drop policy if exists "own notifications" on public.notifications;
create policy "own notifications" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "mark own notifications read" on public.notifications;
create policy "mark own notifications read" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
