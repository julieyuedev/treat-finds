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
    select: { id: true, slug: true, name: true, type: true, ref: true, url: true, slot: true, kind: true, area: true },
    orderBy: { slug: "asc" },
  });
  return NextResponse.json({ sources });
}
