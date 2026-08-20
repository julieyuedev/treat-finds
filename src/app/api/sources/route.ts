import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRunnerAuth, unauthorized } from "@/lib/runnerAuth";

export const runtime = "nodejs";

// GET /api/sources — enabled sources for the runner to fetch. The app is the
// source of truth, so adding/disabling a source needs no runner change.
export async function GET(req: NextRequest) {
  if (!checkRunnerAuth(req)) return unauthorized();
  const sources = await prisma.source.findMany({
    where: { enabled: true },
    select: { id: true, slug: true, name: true, type: true, ref: true, url: true, slot: true, kind: true, area: true, lane: true, contentHash: true },
    orderBy: { slug: "asc" },
  });
  // Items Julie actually filmed in the last 30 days, with the venue they came
  // from. This is what populates the venue-cooldown and theme-fatigue rules;
  // before producedAt existed both ran on empty lists and did nothing.
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const producedItems = await prisma.item.findMany({
    where: { producedAt: { gte: since } },
    select: {
      name: true,
      producedAt: true,
      source: { select: { name: true, kind: true, cooldownExempt: true } },
    },
    orderBy: { producedAt: "desc" },
  });
  const produced = producedItems.map((i) => ({
    name: i.name,
    venue: i.source.name,
    kind: i.source.kind,
    cooldownExempt: i.source.cooldownExempt,
    producedAt: i.producedAt,
  }));

  // Julie's lameness verdicts, newest first. Fed to the ranker as calibration
  // so the weirdness bar is learned rather than inferred from a written rubric.
  const ratedItems = await prisma.item.findMany({
    where: { NOT: { lameness: null } },
    select: { name: true, lameness: true, ratedAt: true },
    orderBy: { ratedAt: "desc" },
    take: 60,
  });

  let schedulePaused = false;
  try {
    const r = await prisma.$queryRawUnsafe<{ value: string }[]>(
      `SELECT value FROM "Setting" WHERE key = 'schedule_paused'`,
    );
    schedulePaused = r?.[0]?.value === "1";
  } catch {
    // Setting table missing — treat as not paused.
  }

  return NextResponse.json({ sources, produced, rated: ratedItems, schedulePaused });
}
