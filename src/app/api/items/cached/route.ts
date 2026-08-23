import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRunnerAuth, unauthorized } from "@/lib/runnerAuth";

export const runtime = "nodejs";

// GET /api/items/cached?days=45 — every stored item seen recently, keyed by
// source id. The runner uses this to rebuild a source's contribution without
// paying for extraction when that source has posted nothing since last run.
// Produced items are excluded: once Julie has filmed something it is retired,
// and reviving it from cache would undo the retirement.
export async function GET(req: NextRequest) {
  if (!checkRunnerAuth(req)) return unauthorized();

  const days = Math.min(180, Math.max(1, Number(req.nextUrl.searchParams.get("days")) || 45));
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const items = await prisma.item.findMany({
    where: { lastSeenAt: { gte: since }, producedAt: null, dismissedAt: null },
    select: {
      sourceId: true,
      name: true,
      normalizedName: true,
      category: true,
      imageUrl: true,
      permalink: true,
      emphasis: true,
      sourceLikes: true,
      isSeasonal: true,
      seasonalTag: true,
      timesSeen: true,
      lastSeenAt: true,
    },
    orderBy: { lastSeenAt: "desc" },
  });

  const bySource: Record<string, unknown[]> = {};
  for (const i of items) {
    (bySource[i.sourceId] ??= []).push({
      name: i.name,
      normalized_name: i.normalizedName,
      category: i.category,
      image_url: i.imageUrl,
      permalink: i.permalink,
      emphasis: i.emphasis,
      source_likes: i.sourceLikes,
      is_seasonal: i.isSeasonal,
      seasonal_tag: i.seasonalTag,
      times_seen: i.timesSeen,
      last_seen_at: i.lastSeenAt.toISOString(),
    });
  }

  return NextResponse.json({ days, total: items.length, bySource });
}
