import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRunnerAuth, unauthorized } from "@/lib/runnerAuth";

export const runtime = "nodejs";

type InPlace = {
  name: string;
  place_id: string;
  rating?: number;
  user_ratings_total?: number;
  vicinity?: string;
};

// POST /api/sources/discover — register Google Places hits as DISABLED candidate
// sources (type=place) for Julie to review. She finds their IG handle and flips
// them to ig_business, or dismisses. Keeps discovery from auto-ballooning cost.
export async function POST(req: NextRequest) {
  if (!checkRunnerAuth(req)) return unauthorized();

  let body: { places: InPlace[]; lane?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!Array.isArray(body.places)) {
    return NextResponse.json({ error: "missing_required_fields" }, { status: 400 });
  }

  let added = 0;
  for (const p of body.places) {
    if (!p.place_id || !p.name) continue;
    const slug = `place-${p.place_id}`.slice(0, 64);
    const existing = await prisma.source.findUnique({ where: { slug }, select: { id: true } });
    if (existing) continue;
    await prisma.source.create({
      data: {
        slug,
        name: p.name,
        type: "place",
        ref: p.place_id,
        kind: "local",
        area: p.vicinity ?? null,
        // Which ticket lane this area feeds, so a downtown find is not filed
        // next to the H Mart plaza.
        lane: body.lane ?? null,
        enabled: false,
        discovered: true,
      },
    });
    added += 1;
  }

  return NextResponse.json({ ok: true, added, scanned: body.places.length });
}
