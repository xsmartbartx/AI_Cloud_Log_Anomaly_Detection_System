import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createPgliteDb, migrate, type Db } from "../lib/db";
import { applyCorePlan } from "../lib/core-plan";
import { isPlatformOwner, ownerOrg, ownerOrgs, ownerOverview, ownerPin } from "../lib/owner";

let db: Db;
before(async () => {
  db = await createPgliteDb();
  await migrate(db);
  for (const [org, email, plan] of [["org_acme", "ann@acme.test", "pro"], ["org_globex", "bob@globex.test", "free"]]) {
    const [o] = await db.query<{ id: string }>("insert into organizations (clerk_org_id, name, plan) values ($1,$1,$2) returning id", [org, plan]);
    await db.query("insert into members (org_id, clerk_user_id, email, role) values ($1,$2,$3,'owner')", [o.id, `user_${org}`, email]);
  }
});

const events = () => db.query<{ clerk_user_id: string; subject: string; org_id: string | null }>("select clerk_user_id, subject, org_id from owner_audit_events order by occurred_at, id");

test("only pinned user ids are the platform owner, and an empty pin means nobody", () => {
  assert.equal(isPlatformOwner("user_boss", ownerPin("")), false);
  assert.equal(isPlatformOwner("user_boss", ownerPin(" user_boss , user_two ")), true);
  assert.equal(isPlatformOwner("user_org_acme", ownerPin("user_boss")), false);
  assert.equal(isPlatformOwner(undefined, ownerPin("user_boss")), false);
});

test("the owner sees every organization and every read is audited", async () => {
  const ov = await ownerOverview(db, "user_boss");
  assert.equal(ov.organizations, 2);
  assert.equal(ov.people, 2);
  const all = await ownerOrgs(db, "user_boss");
  assert.deepEqual(all.items.map((o) => o.clerkOrgId).sort(), ["org_acme", "org_globex"]);
  const found = await ownerOrgs(db, "user_boss", "BOB@");
  assert.deepEqual(found.items.map((o) => o.clerkOrgId), ["org_globex"]);
  const detail = await ownerOrg(db, "user_boss", found.items[0].id);
  assert.deepEqual(detail?.members.map((m) => m.email), ["bob@globex.test"]);
  assert.equal(await ownerOrg(db, "user_boss", "not-a-uuid"), null);
  assert.equal(await ownerOrg(db, "user_boss", "00000000-0000-0000-0000-000000000000"), null);

  const rows = await events();
  assert.equal(rows.length, 4);
  assert.ok(rows.every((r) => r.clerk_user_id === "user_boss"));
  assert.equal(rows[0].subject, "overview");
  assert.equal(rows[3].org_id, found.items[0].id);
});

test("an organization's page says whether Core reported its plan as paid or complimentary", async () => {
  const [o] = await db.query<{ id: string }>("insert into organizations (clerk_org_id, name) values ('org_plan','org_plan') returning id");
  const plan = async () => { const org = (await ownerOrg(db, "user_boss", o.id))!.org; return [org.plan, org.paidUntil?.toISOString().slice(0, 10) ?? null, org.complimentary]; };
  assert.deepEqual(await plan(), ["free", null, false]);
  await applyCorePlan(db, { clerkOrgId: "org_plan", plan: "pro", asOf: 1, periodEnd: Date.UTC(2027, 0, 31) / 1000, complimentary: false });
  assert.deepEqual(await plan(), ["pro", "2027-01-31", false]);
  await applyCorePlan(db, { clerkOrgId: "org_plan", plan: "scale", asOf: 2, periodEnd: null, complimentary: true });
  assert.deepEqual(await plan(), ["scale", null, true]);
  await db.query("delete from organizations where id=$1", [o.id]);
});

test("the audit trail outlives a deleted organization", async () => {
  const [o] = await db.query<{ id: string }>("insert into organizations (clerk_org_id, name) values ('org_gone','org_gone') returning id");
  await ownerOrg(db, "user_boss", o.id);
  await db.query("delete from organizations where id=$1", [o.id]);
  assert.equal((await db.query("select 1 from owner_audit_events where org_id=$1", [o.id])).length, 1);
});
