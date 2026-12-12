begin;

create schema if not exists kaise_kiya;
revoke all on schema kaise_kiya from public;

create table if not exists kaise_kiya.families (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  password_hash text not null,
  revision integer not null default 1,
  settings jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists kaise_kiya.login_limits (
  bucket text primary key,
  attempts integer not null,
  expires_at timestamptz not null
);
create index if not exists login_limits_expiry on kaise_kiya.login_limits(expires_at);

create table if not exists kaise_kiya.devices (
  token_hash text primary key,
  family_id uuid not null references kaise_kiya.families(id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists devices_expiry on kaise_kiya.devices(expires_at);
create index if not exists devices_family on kaise_kiya.devices(family_id);

create table if not exists kaise_kiya.learners (
  family_id uuid not null references kaise_kiya.families(id) on delete cascade,
  avatar smallint not null check (avatar between 0 and 2),
  progress jsonb not null,
  checkpoint jsonb,
  history jsonb not null check (jsonb_array_length(history) <= 24),
  primary key (family_id, avatar)
);

create or replace view kaise_kiya.sessions as
  select family_id, avatar, entry as practice, true as completed
    from kaise_kiya.learners, lateral jsonb_array_elements(history) as entry
  union all
  select family_id, avatar, checkpoint, false
    from kaise_kiya.learners where checkpoint is not null;

create or replace view kaise_kiya.attempts as
  select family_id, avatar, practice->>'date' as completed_at_ms, completed,
    step, attempt->>'method' as method, attempt
  from kaise_kiya.sessions,
    lateral jsonb_array_elements(practice->'attempts') with ordinality as steps(attempt, step);

create or replace view kaise_kiya.strategies as
  select family_id, avatar, key as method, value as example,
    coalesce((progress->'taught'->>key)::boolean, false) as taught_to_chiku
  from kaise_kiya.learners, lateral jsonb_each(progress->'examples');

commit;
