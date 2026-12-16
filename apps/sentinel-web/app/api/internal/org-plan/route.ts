import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { applyCorePlan, fromPush, pushSchema, verifyCoreRequest } from "@/lib/core-plan";

const MAX_BYTES = 4096;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

/** NEXORA Core pushes one organization's plan here. Contract: lib/core-plan.ts and docs/console-contract.md. */
export async function POST(req: Request) {
  const secret = process.env.NEXORA_SYNC_SECRET;
  if (!secret) return json({ error: "not_found" }, 404);
  const raw = await req.text();
  if (Buffer.byteLength(raw, "utf8") > MAX_BYTES) return json({ error: "too_large" }, 413);
  const ok = verifyCoreRequest({
    secret,
    timestamp: req.headers.get("x-nexora-timestamp") ?? "",
    signature: req.headers.get("x-nexora-signature") ?? "",
    message: raw,
    nowSeconds: Date.now() / 1000,
  });
  if (!ok) return json({ error: "unauthorized" }, 401);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return json({ error: "bad_request" }, 400); }
  const parsed = pushSchema.safeParse(body);
  if (!parsed.success) return json({ error: "bad_request" }, 400);
  const status = await applyCorePlan(await getDb(), fromPush(parsed.data));
  return json({ status });
}
