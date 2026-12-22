-- Every read the platform owner makes in the cross-organization owner view (/app/owner).
-- org_id has no foreign key so the trail outlives a deleted organization.
create table owner_audit_events (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text not null,
  action text not null,
  subject text,
  org_id uuid,
  occurred_at timestamptz not null default now()
);
create index on owner_audit_events (occurred_at desc);
create index on owner_audit_events (org_id);
