import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRunnerAuth, unauthorized } from "@/lib/runnerAuth";

export const runtime = "nodejs";

type InItem = {
  name: string;
  normalizedName: string;
  category?: string;
  description?: string;
  image_url?: string;
  permalink?: string;
  emphasis?: number;
  source_likes?: number;
  is_seasonal?: boolean;
  seasonal_tag?: string;
};

// POST /api/items/upsert — upsert one source's items into Item history. Returns
// each item's isNew (created this run) + timesSeen so the runner's analyst can
// rank by novelty. Newness is computed here, never guessed by the runner.
export async function POST(req: NextRequest) {
  if (!checkRunnerAuth(req)) return unauthorized();

  let body: { sourceId: string; items: InItem[]; contentHash?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!body.sourceId || !Array.isArray(body.items)) {
    return NextResponse.json({ error: "missing_required_fields" }, { status: 400 });
  }

  // Remember what this source's text looked like, so the next run can tell
  // whether anything actually changed before paying to read it again.
  if (body.contentHash) {
    await prisma.source.update({
      where: { id: body.sourceId },
      data: { contentHash: body.contentHash },
    });
  }

  const now = new Date();
  const results: {
    name: string;
    normalizedName: string;
    isNew: boolean;
    timesSeen: number;
    dismissed?: boolean;
  }[] = [];

  for (const it of body.items) {
    const normalizedName = (it.normalizedName || it.name || "").trim().toLowerCase();
    if (!normalizedName) continue;

    const existing = await prisma.item.findUnique({
      where: { sourceId_normalizedName: { sourceId: body.sourceId, normalizedName } },
      select: { id: true, timesSeen: true },
    });

    if (!existing) {
      await prisma.item.create({
        data: {
          sourceId: body.sourceId,
          name: it.name,
          normalizedName,
          category: it.category ?? null,
          description: it.description ?? null,
          imageUrl: it.image_url ?? null,
          permalink: it.permalink ?? null,
          emphasis: it.emphasis ?? 0,
          sourceLikes: it.source_likes ?? 0,
          isSeasonal: it.is_seasonal ?? false,
          seasonalTag: it.seasonal_tag || null,
          firstSeenAt: now,
          lastSeenAt: now,
          timesSeen: 1,
        },
      });
      results.push({ name: it.name, normalizedName, isNew: true, timesSeen: 1 });
    } else {
      const updated = await prisma.item.update({
        where: { id: existing.id },
        data: {
          lastSeenAt: now,
          timesSeen: { increment: 1 },
          // Refresh mutable signal fields from the latest observation.
          category: it.category ?? undefined,
          description: it.description ?? undefined,
          imageUrl: it.image_url ?? undefined,
          permalink: it.permalink ?? undefined,
          emphasis: it.emphasis ?? undefined,
          sourceLikes: it.source_likes ?? undefined,
          isSeasonal: it.is_seasonal ?? undefined,
          seasonalTag: it.seasonal_tag || undefined,
        },
        select: { timesSeen: true, dismissedAt: true },
      });
      results.push({
        name: it.name,
        normalizedName,
        isNew: false,
        timesSeen: updated.timesSeen,
        dismissed: updated.dismissedAt !== null,
      });
    }
  }

  await prisma.source.update({ where: { id: body.sourceId }, data: { lastSeenAt: now } });

  return NextResponse.json({ results });
}
