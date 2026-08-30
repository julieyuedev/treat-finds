import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRunnerAuth, unauthorized } from "@/lib/runnerAuth";
import { benchedVenues, producedSince } from "@/lib/cooldown";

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
  // Items Julie actually filmed inside the cooldown window, with the venue they
  // came from. This is what populates the venue-cooldown and theme-fatigue
  // rules; before producedAt existed both ran on empty lists and did nothing.
  // The wider of the two windows. benchedVenues narrows this to the cooldown
  // itself, so theme fatigue keeps its full history either way.
  const since = producedSince();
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

  // The approval queue: seeded but not yet trusted. Sent on every call rather
  // than behind a flag because it is a couple of dozen short rows, and a
  // separate endpoint would be a second thing to keep authorized.
  const candidates = await prisma.source.findMany({
    where: { enabled: false, discovered: true },
    select: { slug: true, name: true, ref: true, type: true, kind: true, area: true },
    orderBy: { slug: "asc" },
  });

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

  // Venues the runner must not propose this cycle. Computed here rather than
  // in the runner so the window and the exemption rule have one definition, and
  // so Backstage can show the same list the ticket is actually built from.
  const benched = benchedVenues(
    producedItems.map((i) => ({
      venue: i.source.name,
      producedAt: i.producedAt,
      cooldownExempt: i.source.cooldownExempt,
    })),
  );

  return NextResponse.json({ sources, candidates, produced, benched, rated: ratedItems, schedulePaused });
}
