import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { pullCorePlans } from "@/lib/core-plan";

/** Hourly (deploy/oci/sync-plans.sh). Pulls every organization's plan from NEXORA Core. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await pullCorePlans(await getDb()));
  } catch (e) {
    console.error("plan sync from Core failed:", e instanceof Error ? e.message : "unknown error");
    return NextResponse.json({ error: "core_unavailable" }, { status: 502 });
  }
}
