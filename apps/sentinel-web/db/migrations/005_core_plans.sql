-- Plans are bought in the NEXORA Console. Core tells Linegist each organization's plan: it pushes a change
-- and Linegist pulls the full list on a schedule. One row per Clerk organization Core has told us about,
-- kept even before anyone from it signs in here, so the org starts on its plan. as_of (Unix seconds, from
-- Core) orders updates: an update older than the one already applied is ignored.
create table core_plans (
  clerk_org_id text primary key,
  plan text not null check (plan in ('free','starter','pro','business','scale')),
  as_of bigint not null,
  period_end timestamptz,
  complimentary boolean not null default false,
  updated_at timestamptz not null default now()
);
