import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// POST /api/sources/toggle — flip a source on or off from the dashboard.
//
// The dashboard itself is unauthenticated (no middleware, public on Vercel), so
// this WRITE path has to carry its own gate or anyone who finds the URL could
// disable Julie's sources. Prefers ADMIN_SECRET so a secret pasted into a
// browser can't also be used to forge digest ingests via RUNNER_SECRET; falls
// back to RUNNER_SECRET so the page works before ADMIN_SECRET is configured.
function authorized(req: NextRequest): boolean {
  const expected = process.env.ADMIN_SECRET || process.env.RUNNER_SECRET;
  if (!expected) return false;
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session && !authorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { slug?: unknown; enabled?: unknown; cooldownExempt?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const { slug, enabled, cooldownExempt } = body;
  if (typeof slug !== "string" || !slug) {
    return NextResponse.json({ error: "slug (string) required" }, { status: 400 });
  }
  const data: { enabled?: boolean; cooldownExempt?: boolean } = {};
  if (typeof enabled === "boolean") data.enabled = enabled;
  if (typeof cooldownExempt === "boolean") data.cooldownExempt = cooldownExempt;
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "enabled or cooldownExempt (boolean) required" }, { status: 400 });
  }

  const existing = await prisma.source.findUnique({ where: { slug } });
  if (!existing) {
    return NextResponse.json({ error: `no source with slug '${slug}'` }, { status: 404 });
  }

  const updated = await prisma.source.update({ where: { slug }, data });
  return NextResponse.json({
    slug: updated.slug,
    enabled: updated.enabled,
    cooldownExempt: updated.cooldownExempt,
  });
}
