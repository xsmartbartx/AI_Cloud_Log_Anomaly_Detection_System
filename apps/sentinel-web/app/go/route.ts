import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Entry from onenexora.com into the app. Behind the edge proxy, req.url carries the
 * container's bind address (0.0.0.0:3000), so the public origin comes from APP_URL.
 */
export function GET(req: Request) {
  const base = process.env.APP_URL || new URL(req.url).origin;
  return NextResponse.redirect(new URL("/app", base));
}
