-- 0001_extensions_and_helpers.sql
-- Foundation extensions, private schema for security-sensitive helpers, and shared trigger utilities.

create extension if not exists pgcrypto with schema extensions;

-- Dedicated non-exposed schema for internal RLS helpers and triggers
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Standard updated_at trigger function
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Safe slug sanitizer for organization slugs and branch codes
create or replace function private.normalize_slug(p_input text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(both '-' from regexp_replace(lower(coalesce(p_input, '')), '[^a-z0-9]+', '-', 'g'));
$$;
