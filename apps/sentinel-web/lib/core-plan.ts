import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Db } from "./db";
import { PLANS, type PlanId } from "./plans";

/**
 * Plans come from NEXORA Core, which owns billing for every product (Stripe checkout, portal and webhook
 * live there). Two paths, one shared secret (NEXORA_SYNC_SECRET here, SENTINEL_SYNC_SECRET in Core):
 *  - push: Core POSTs one organization's plan to /api/internal/org-plan after a change and on a schedule;
 *  - pull: Linegist GETs every organization's plan from Core (/api/cron/sync-plans, run by cron), so a push
 *    missed while Linegist was down heals by itself. An organization not in the list is on Free.
 * Both are signed HMAC-SHA256(secret, "<timestamp>.<message>"), hex; the message is the raw JSON body for a
 * push and "GET <path>" for a pull. Requests more than five minutes off are refused.
 */
export const SYNC_WINDOW_SECONDS = 300;
export const PRODUCT = "sentinel";
export const PULL_PATH = `/v1/internal/entitlements/${PRODUCT}`;

export const signCore = (secret: string, timestamp: string | number, message: string) =>
  createHmac("sha256", secret).update(`${timestamp}.${message}`).digest("hex");

export function verifyCoreRequest(input: { secret: string | undefined; timestamp: string; signature: string; message: string; nowSeconds: number }): boolean {
  const { secret, timestamp, signature, message, nowSeconds } = input;
  if (!secret || !/^\d{1,12}$/.test(timestamp) || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > SYNC_WINDOW_SECONDS) return false;
  const want = Buffer.from(signCore(secret, timestamp, message), "hex");
  const got = Buffer.from(signature, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

export type CorePlan = { clerkOrgId: string; plan: PlanId; asOf: number; periodEnd: number | null; complimentary: boolean };

const planId = z.enum(PLANS.map((p) => p.id) as [PlanId, ...PlanId[]]);
const orgId = z.string().min(1).max(128);
const periodEnd = z.number().int().nonnegative().nullable().optional();

/** Core's push body. Extra keys are ignored so Core can add fields without breaking Linegist. */
export const pushSchema = z.object({
  clerk_org_id: orgId,
  product: z.literal(PRODUCT),
  plan_id: planId,
  as_of: z.number().int().nonnegative(),
  current_period_end: periodEnd,
  complimentary: z.boolean().optional(),
});

/** One entry of Core's pull response. */
const entitlementSchema = z.object({
  org_id: orgId,
  product: z.literal(PRODUCT),
  plan_id: planId,
  current_period_end: periodEnd,
  complimentary: z.boolean().optional(),
});
export const pullSchema = z.object({ entitlements: z.array(entitlementSchema) });

export const fromPush = (b: z.infer<typeof pushSchema>): CorePlan => ({
  clerkOrgId: b.clerk_org_id, plan: b.plan_id, asOf: b.as_of, periodEnd: b.current_period_end ?? null, complimentary: !!b.complimentary,
});

const toTimestamp = (s: number | null) => (s === null ? null : new Date(s * 1000).toISOString());

/** The organization's own plan follows core_plans; an organization Core never named is on Free. */
const SYNC_ORGS = `update organizations o set plan = coalesce((select c.plan from core_plans c where c.clerk_org_id = o.clerk_org_id), 'free'), updated_at = now()
  where o.plan is distinct from coalesce((select c.plan from core_plans c where c.clerk_org_id = o.clerk_org_id), 'free')`;

/** Applies one organization's plan unless a newer update was already applied. */
export async function applyCorePlan(db: Db, p: CorePlan): Promise<"applied" | "stale"> {
  return db.tx(async (q) => {
    const rows = await q(
      `insert into core_plans (clerk_org_id, plan, as_of, period_end, complimentary) values ($1,$2,$3,$4,$5)
       on conflict (clerk_org_id) do update set plan = excluded.plan, as_of = excluded.as_of, period_end = excluded.period_end,
         complimentary = excluded.complimentary, updated_at = now()
       where core_plans.as_of <= excluded.as_of returning clerk_org_id`,
      [p.clerkOrgId, p.plan, p.asOf, toTimestamp(p.periodEnd), p.complimentary]);
    if (rows.length === 0) return "stale";
    await q("update organizations set plan=$2, updated_at=now() where clerk_org_id=$1 and plan is distinct from $2", [p.clerkOrgId, p.plan]);
    return "applied";
  });
}

/**
 * Applies Core's full list as of `asOf`: every listed organization gets its plan, every other one is on Free.
 * An update pushed after `asOf` wins over the list.
 */
export async function applyCorePlanList(db: Db, plans: CorePlan[], asOf: number): Promise<{ applied: number; freed: number }> {
  let applied = 0;
  for (const p of plans) if ((await applyCorePlan(db, { ...p, asOf })) === "applied") applied++;
  return db.tx(async (q) => {
    const freed = await q(
      `update core_plans set plan='free', complimentary=false, period_end=null, as_of=$1, updated_at=now()
       where as_of <= $1 and plan <> 'free' and not (clerk_org_id = any($2::text[])) returning clerk_org_id`,
      [asOf, plans.map((p) => p.clerkOrgId)]);
    await q(SYNC_ORGS);
    return { applied, freed: freed.length };
  });
}

export const coreApiUrl = () => (process.env.NEXORA_API_URL ?? "https://api.onenexora.com").replace(/\/+$/, "");

/** Pulls every organization's plan from Core and applies it. Throws when Core cannot be read. */
export async function pullCorePlans(db: Db, opts: { fetchImpl?: typeof fetch; nowMs?: number } = {}) {
  const secret = process.env.NEXORA_SYNC_SECRET;
  if (!secret) throw new Error("NEXORA_SYNC_SECRET is not set.");
  const asOf = Math.floor((opts.nowMs ?? Date.now()) / 1000);
  const res = await (opts.fetchImpl ?? fetch)(`${coreApiUrl()}${PULL_PATH}`, {
    headers: { "x-nexora-timestamp": String(asOf), "x-nexora-signature": signCore(secret, asOf, `GET ${PULL_PATH}`) },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Core answered HTTP ${res.status}.`);
  const body = pullSchema.parse(await res.json());
  const plans = body.entitlements.map((e): CorePlan => ({
    clerkOrgId: e.org_id, plan: e.plan_id, asOf, periodEnd: e.current_period_end ?? null, complimentary: !!e.complimentary,
  }));
  return applyCorePlanList(db, plans, asOf);
}

/** Where plans are bought: the NEXORA Console's billing page. */
export const consoleBillingUrl = () => `${(process.env.NEXORA_CONSOLE_URL ?? "https://console.onenexora.com").replace(/\/+$/, "")}/billing`;
