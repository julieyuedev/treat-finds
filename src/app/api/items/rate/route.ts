import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// POST /api/items/rate — record how lame a suggestion was, 1-5.
//
// Two tiers on purpose. Julie's ratings (Google session or bearer secret) are
// the ranker's calibration — they go back into the prompt as her verdicts, so
// they must stay hers alone. Anyone else's rating is welcome but lands in
// VisitorVote: crowd opinion she can consult later, never taste training.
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

const norm = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean).join(" ");

export async function POST(req: NextRequest) {
  let body: { name?: unknown; lameness?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const { name, lameness } = body;
  if (typeof name !== "string" || !name.trim() || name.length > 200) {
    return NextResponse.json({ error: "name (string, <=200 chars) required" }, { status: 400 });
  }
  // null clears a rating; otherwise it must be an integer 1-5.
  if (lameness !== null && (typeof lameness !== "number" || !Number.isInteger(lameness) || lameness < 1 || lameness > 5)) {
    return NextResponse.json({ error: "lameness must be 1-5 or null" }, { status: 400 });
  }

  const normalized = norm(name);
  const session = await auth();

  if (session || authorized(req)) {
    const updated = await prisma.item.updateMany({
      where: { normalizedName: normalized },
      data: { lameness: lameness as number | null, ratedAt: lameness === null ? null : new Date() },
    });
    if (updated.count === 0) {
      return NextResponse.json({ error: `no item matching '${name}'` }, { status: 404 });
    }
    return NextResponse.json({ name, lameness, matched: updated.count, verdict: "julie" });
  }

  // Anonymous visitor. Votes only count for treats that actually exist, and a
  // cleared rating simply isn't recorded — visitors append, never erase.
  if (lameness === null) return NextResponse.json({ ok: true, verdict: "visitor" });
  const exists = await prisma.item.findFirst({ where: { normalizedName: normalized }, select: { id: true } });
  if (!exists) {
    return NextResponse.json({ error: `no item matching '${name}'` }, { status: 404 });
  }
  await prisma.$executeRawUnsafe(
    `INSERT INTO "VisitorVote" ("normalizedName", lameness) VALUES ($1, $2)`,
    normalized,
    lameness,
  );
  return NextResponse.json({ ok: true, verdict: "visitor" });
}
