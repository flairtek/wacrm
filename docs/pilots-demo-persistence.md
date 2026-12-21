# Pilot demo persistence — migration draft (NOT APPLIED)

Status: **NOT APPLIED.** The working pilot demos currently persist
lead/audit/cap state in the browser (localStorage) for preview only.
Do not run this SQL without owner approval and a reviewed migration.

When a real pilot client starts, leads and audit events should move to
the database with row-level security scoped to the account, e.g.:

```sql
-- DRAFT ONLY — NOT APPLIED
create table if not exists public.pilot_demo_leads (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  pilot_slug text not null,
  lead jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.pilot_demo_audit (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  pilot_slug text not null,
  event text not null,
  created_at timestamptz not null default now()
);
-- Enable RLS and add account-scoped policies before any use.
```

Daily AI cap enforcement should also move to a DB counter at that
point; the preview cap is server-memory + browser mirrored.
