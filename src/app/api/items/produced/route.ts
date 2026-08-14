import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// POST /api/items/produced — mark an item as filmed and posted, or undo it.
//
// This is the ground truth the venue-cooldown and theme-fatigue rules were
// missing. Digest candidates are proposals: 6-12 per run, of which one or two
// actually get made. Treating "appeared in a digest" as "covered" over-suppressed
// badly, so nothing populated those rules. A produced item retires itself, its
// venue, and its theme from future digests.
//
// Same gate as the sources toggle: the dashboard is public, so the write path
// carries its own bearer check.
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

  let body: { name?: unknown; produced?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const { name, produced } = body;
  if (typeof name !== "string" || !name.trim() || typeof produced !== "boolean") {
    return NextResponse.json({ error: "name (string) and produced (boolean) required" }, { status: 400 });
  }

  // Candidates carry a display name, not an item id, and the same treat can be
  // extracted from more than one source. Match on the normalized name so
  // marking "Pork Sung Mini Cake" retires every copy of it.
  const updated = await prisma.item.updateMany({
    where: { normalizedName: norm(name) },
    data: { producedAt: produced ? new Date() : null },
  });

  if (updated.count === 0) {
    return NextResponse.json({ error: `no item matching '${name}'`, matched: 0 }, { status: 404 });
  }
  return NextResponse.json({ name, produced, matched: updated.count });
}
