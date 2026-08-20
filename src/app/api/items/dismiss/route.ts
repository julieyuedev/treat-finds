import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// POST /api/items/dismiss — tick or untick "don't regenerate" on a treat.
// Julie only, since this shapes what the engine is allowed to suggest.
// Matched on the normalized name rather than an id so a dismissal covers the
// same treat wherever it turns up: the ranker cites one source, but the same
// item often sits in several feeds.
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: { name?: string; dismissed?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const normalized = (body.name ?? "").trim().toLowerCase();
  if (!normalized) return NextResponse.json({ error: "missing_name" }, { status: 400 });

  const res = await prisma.item.updateMany({
    where: { normalizedName: normalized },
    data: { dismissedAt: body.dismissed ? new Date() : null },
  });

  return NextResponse.json({ ok: true, updated: res.count, dismissed: !!body.dismissed });
}
