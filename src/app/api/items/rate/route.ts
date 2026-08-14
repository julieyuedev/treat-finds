import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// POST /api/items/rate — record how lame a suggestion was, 1-5.
//
// The weirdness bar was previously a written rubric the ranker interpreted on
// its own, which produced a lot of competent-but-boring picks. Ratings turn it
// into a learned signal: rated items go back into the prompt as calibration
// examples, so "weird enough" is defined by Julie's actual verdicts.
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
  // Google session (set by signing in at /admin) or the bearer secret. These
  // writes feed cooldowns and ranking calibration, so strangers stay read-only.
  const session = await auth();
  if (!session && !authorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { name?: unknown; lameness?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const { name, lameness } = body;
  if (typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ error: "name (string) required" }, { status: 400 });
  }
  // null clears a rating; otherwise it must be 1-5.
  if (lameness !== null && (typeof lameness !== "number" || lameness < 1 || lameness > 5)) {
    return NextResponse.json({ error: "lameness must be 1-5 or null" }, { status: 400 });
  }

  const updated = await prisma.item.updateMany({
    where: { normalizedName: norm(name) },
    data: { lameness: lameness as number | null, ratedAt: lameness === null ? null : new Date() },
  });

  if (updated.count === 0) {
    return NextResponse.json({ error: `no item matching '${name}'` }, { status: 404 });
  }
  return NextResponse.json({ name, lameness, matched: updated.count });
}
