import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// GET  /api/admin/schedule — current pause state (public read, it's harmless)
// POST /api/admin/schedule — pause or resume the Sun/Wed cron (secret-gated:
// this one can silence the radar, so it keeps auth even while item writes
// are open).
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

async function readPaused(): Promise<boolean> {
  try {
    const r = await prisma.$queryRawUnsafe<{ value: string }[]>(
      `SELECT value FROM "Setting" WHERE key = 'schedule_paused'`,
    );
    return r?.[0]?.value === "1";
  } catch {
    return false;
  }
}

export async function GET() {
  return NextResponse.json({ paused: await readPaused() });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session && !authorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let body: { paused?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (typeof body.paused !== "boolean") {
    return NextResponse.json({ error: "paused (boolean) required" }, { status: 400 });
  }
  await prisma.$executeRawUnsafe(
    `INSERT INTO "Setting" (key, value) VALUES ('schedule_paused', $1)
     ON CONFLICT (key) DO UPDATE SET value = $1`,
    body.paused ? "1" : "0",
  );
  return NextResponse.json({ paused: body.paused });
}
