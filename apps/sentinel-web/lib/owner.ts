import { notFound } from "next/navigation";
import type { Db } from "./db";

/**
 * The platform owner's read-only view across every organization. Only the NEXORA account user ids in
 * NEXORA_OWNER_USER_IDS (the same value the NEXORA console uses) reach it; for everyone else, and for
 * everyone while the pin is empty, the pages do not exist. Every read is written to owner_audit_events.
 */
export const OWNER_PAGE_SIZE = 50;

export function ownerPin(raw = process.env.NEXORA_OWNER_USER_IDS ?? ""): Set<string> {
  return new Set(raw.split(",").map((s) => s.trim()).filter(Boolean));
}

export function isPlatformOwner(clerkUserId: string | undefined, pin = ownerPin()): boolean {
  return !!clerkUserId && pin.has(clerkUserId);
}

/** The signed-in owner's user id, or a 404. */
export async function requireOwner(): Promise<string> {
  const { requireCtx } = await import("./auth");
  const { member } = await requireCtx();
  if (!isPlatformOwner(member.clerkUserId)) notFound();
  return member.clerkUserId;
}

export async function recordOwnerEvent(db: Db, owner: string, subject: string, orgId: string | null = null) {
  await db.query("insert into owner_audit_events (clerk_user_id, action, subject, org_id) values ($1,'owner.viewed',$2,$3)", [owner, subject, orgId]);
}

const period = (d = new Date()) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
const n = (v: unknown) => Number(v ?? 0);

export async function ownerOverview(db: Db, owner: string) {
  const [row] = await db.query<Record<string, unknown>>(
    `select (select count(*) from organizations) as orgs,
            (select count(distinct clerk_user_id) from members) as people,
            (select count(*) from api_keys where revoked_at is null) as keys,
            (select coalesce(sum(scans_used),0) from usage_counters where period=$1) as scans`, [period()]);
  const plans = await db.query<{ plan: string; n: unknown }>("select plan, count(*) as n from organizations group by plan order by plan");
  await recordOwnerEvent(db, owner, "overview");
  return {
    organizations: n(row.orgs), people: n(row.people), activeKeys: n(row.keys), scansThisMonth: n(row.scans),
    plans: plans.map((p) => ({ plan: p.plan, count: n(p.n) })),
  };
}

export type OwnerOrgRow = { id: string; name: string; clerkOrgId: string; plan: string; members: number; scansThisMonth: number; createdAt: Date };

export async function ownerOrgs(db: Db, owner: string, q = "", offset = 0) {
  const like = q.trim() ? `%${q.trim().toLowerCase()}%` : null;
  const where = `where $1::text is null or lower(o.name) like $1 or lower(o.clerk_org_id) like $1
                 or exists (select 1 from members m where m.org_id = o.id and lower(m.email) like $1)`;
  const [{ total }] = await db.query<{ total: unknown }>(`select count(*) as total from organizations o ${where}`, [like]);
  const rows = await db.query<Record<string, any>>(
    `select o.id, o.name, o.clerk_org_id, o.plan, o.created_at,
            (select count(*) from members m where m.org_id = o.id) as members,
            coalesce((select scans_used from usage_counters u where u.org_id = o.id and u.period = $2), 0) as scans
       from organizations o ${where}
      order by o.created_at desc, o.id limit ${OWNER_PAGE_SIZE} offset $3`, [like, period(), Math.max(0, Math.floor(offset))]);
  await recordOwnerEvent(db, owner, `orgs q=${JSON.stringify(q.trim().slice(0, 100))} offset=${offset}`);
  const items: OwnerOrgRow[] = rows.map((r) => ({
    id: r.id, name: r.name, clerkOrgId: r.clerk_org_id, plan: r.plan, members: n(r.members), scansThisMonth: n(r.scans), createdAt: new Date(r.created_at),
  }));
  return { items, total: n(total), offset };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function ownerOrg(db: Db, owner: string, id: string) {
  if (!UUID.test(id)) return null;
  const [o] = await db.query<Record<string, any>>(
    `select o.*, c.period_end as paid_until, coalesce(c.complimentary, false) as complimentary
       from organizations o left join core_plans c on c.clerk_org_id = o.clerk_org_id where o.id=$1`, [id]);
  if (!o) return null;
  const members = await db.query<Record<string, any>>("select email, role, created_at from members where org_id=$1 order by created_at", [id]);
  const keys = await db.query<Record<string, any>>("select name, prefix, last_used_at, revoked_at, created_at from api_keys where org_id=$1 order by created_at desc", [id]);
  const usage = await db.query<Record<string, any>>("select period, scans_used from usage_counters where org_id=$1 order by period desc limit 6", [id]);
  const [scans] = await db.query<Record<string, unknown>>(
    "select count(*) as scans, coalesce(sum(flagged_count),0) as flagged from scans where org_id=$1 and created_at > now() - interval '30 days'", [id]);
  await recordOwnerEvent(db, owner, "org", id);
  return {
    org: { id: o.id as string, name: o.name as string, clerkOrgId: o.clerk_org_id as string, plan: o.plan as string,
      paidUntil: o.paid_until ? new Date(o.paid_until) : null, complimentary: o.complimentary as boolean, retainSamples: !!o.retain_samples, createdAt: new Date(o.created_at) },
    members: members.map((m) => ({ email: m.email as string, role: m.role as string, createdAt: new Date(m.created_at) })),
    keys: keys.map((k) => ({ name: k.name as string, prefix: k.prefix as string, lastUsedAt: k.last_used_at ? new Date(k.last_used_at) : null, revoked: !!k.revoked_at })),
    usage: usage.map((u) => ({ period: u.period as string, scans: n(u.scans_used) })),
    last30: { scans: n(scans.scans), flagged: n(scans.flagged) },
  };
}
