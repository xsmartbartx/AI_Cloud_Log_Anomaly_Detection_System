import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createPgliteDb, migrate, type Db } from "../lib/db";
import { applyCorePlan, applyCorePlanList, pullCorePlans, PULL_PATH, signCore, verifyCoreRequest, type CorePlan } from "../lib/core-plan";
import { provision } from "../lib/provision";

let db: Db;
before(async () => {
  db = await createPgliteDb();
  await migrate(db);
});
beforeEach(async () => {
  await db.query("delete from core_plans");
  await db.query("delete from organizations");
});

const org = async (clerkOrgId: string, plan = "free") =>
  db.query("insert into organizations (clerk_org_id, name, plan) values ($1,$1,$2)", [clerkOrgId, plan]);
const planOf = async (clerkOrgId: string) =>
  (await db.query<{ plan: string }>("select plan from organizations where clerk_org_id=$1", [clerkOrgId]))[0]?.plan;
const p = (clerkOrgId: string, plan: CorePlan["plan"], asOf: number): CorePlan => ({ clerkOrgId, plan, asOf, periodEnd: null, complimentary: false });

test("a signature is accepted only with the right secret, message and a fresh timestamp", () => {
  const now = 1_800_000_000;
  const sig = signCore("s3cret", now, '{"a":1}');
  const base = { secret: "s3cret", timestamp: String(now), signature: sig, message: '{"a":1}', nowSeconds: now };
  assert.equal(verifyCoreRequest(base), true);
  assert.equal(verifyCoreRequest({ ...base, secret: "other" }), false);
  assert.equal(verifyCoreRequest({ ...base, message: '{"a":2}' }), false);
  assert.equal(verifyCoreRequest({ ...base, nowSeconds: now + 301 }), false);
  assert.equal(verifyCoreRequest({ ...base, secret: undefined }), false);
  assert.equal(verifyCoreRequest({ ...base, signature: "zz" }), false);
});

test("a pushed plan applies to the org, and an older update is ignored", async () => {
  await org("org_a");
  assert.equal(await applyCorePlan(db, p("org_a", "pro", 100)), "applied");
  assert.equal(await planOf("org_a"), "pro");
  assert.equal(await applyCorePlan(db, p("org_a", "starter", 90)), "stale");
  assert.equal(await planOf("org_a"), "pro");
  assert.equal(await applyCorePlan(db, p("org_a", "free", 110)), "applied");
  assert.equal(await planOf("org_a"), "free");
});

test("an org that signs in after Core told us its plan starts on that plan", async () => {
  await applyCorePlan(db, p("org_new", "business", 100));
  const { org: row } = await provision(db, { clerkOrgId: "org_new", orgName: "New", clerkUserId: "u1", role: "owner", email: "a@b.test" }, async () => undefined);
  assert.equal(row.plan, "business");
  const { org: other } = await provision(db, { clerkOrgId: "org_other", orgName: "Other", clerkUserId: "u2", role: "owner", email: "c@d.test" }, async () => undefined);
  assert.equal(other.plan, "free");
});

test("the full list sets every listed org and puts every other org on Free", async () => {
  await org("org_paid", "scale"); // e.g. a plan from before billing moved to NEXORA
  await org("org_listed");
  await applyCorePlan(db, p("org_gone", "pro", 50));
  await org("org_gone", "pro");
  const out = await applyCorePlanList(db, [p("org_listed", "starter", 0)], 100);
  assert.deepEqual(out, { applied: 1, freed: 1 });
  assert.equal(await planOf("org_listed"), "starter");
  assert.equal(await planOf("org_gone"), "free");
  assert.equal(await planOf("org_paid"), "free");
});

test("a push newer than the pulled list wins", async () => {
  await org("org_b");
  await applyCorePlan(db, p("org_b", "pro", 200));
  await applyCorePlanList(db, [], 150);
  assert.equal(await planOf("org_b"), "pro");
});

test("pull signs the request and applies Core's answer", async () => {
  process.env.NEXORA_SYNC_SECRET = "pull-secret";
  process.env.NEXORA_API_URL = "https://core.example/";
  await org("org_c");
  let seen: { url: string; headers: Record<string, string> } | undefined;
  const fetchImpl = (async (url: string, init: RequestInit) => {
    seen = { url, headers: init.headers as Record<string, string> };
    return new Response(JSON.stringify({ entitlements: [{ org_id: "org_c", product: "sentinel", plan_id: "business", current_period_end: 1_900_000_000, complimentary: true, limits: {} }] }));
  }) as unknown as typeof fetch;
  const out = await pullCorePlans(db, { fetchImpl, nowMs: 1_800_000_000_000 });
  assert.deepEqual(out, { applied: 1, freed: 0 });
  assert.equal(seen?.url, `https://core.example${PULL_PATH}`);
  assert.equal(seen?.headers["x-nexora-timestamp"], "1800000000");
  assert.equal(seen?.headers["x-nexora-signature"], signCore("pull-secret", 1_800_000_000, `GET ${PULL_PATH}`));
  assert.equal(await planOf("org_c"), "business");

  const failing = (async () => new Response("no", { status: 503 })) as unknown as typeof fetch;
  await assert.rejects(() => pullCorePlans(db, { fetchImpl: failing }), /HTTP 503/);
  assert.equal(await planOf("org_c"), "business");
  delete process.env.NEXORA_SYNC_SECRET;
  delete process.env.NEXORA_API_URL;
});
