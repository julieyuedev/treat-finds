import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRunnerAuth, unauthorized } from "@/lib/runnerAuth";
import { runDateForChicago } from "@/lib/runDate";

export const runtime = "nodejs";

type IngestPayload = {
  summary: string;
  candidates: unknown;
  consensus: unknown;
  stats: unknown;
  runUrl: string | null;
  rawJson: unknown;
};

// POST /api/digests/ingest — upsert today's Digest (keyed by Chicago run date)
// and enqueue a pending Discord Notification. Delivery happens in
// /api/notify/dispatch (Vercel Cron).
export async function POST(req: NextRequest) {
  if (!checkRunnerAuth(req)) return unauthorized();

  let body: IngestPayload;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const runDate = runDateForChicago();

  const digest = await prisma.digest.upsert({
    where: { runDate },
    create: {
      runDate,
      summary: body.summary ?? "",
      candidates: (body.candidates ?? []) as never,
      consensus: (body.consensus ?? []) as never,
      stats: (body.stats ?? null) as never,
      runUrl: body.runUrl,
      rawJson: (body.rawJson ?? {}) as never,
    },
    update: {
      summary: body.summary ?? "",
      candidates: (body.candidates ?? []) as never,
      consensus: (body.consensus ?? []) as never,
      stats: (body.stats ?? null) as never,
      runUrl: body.runUrl,
      rawJson: (body.rawJson ?? {}) as never,
      // Don't reset `read` on same-day re-run.
    },
  });

  // Enqueue Discord notification (upsert so a same-day re-run doesn't resurrect
  // an already-sent one).
  await prisma.notification.upsert({
    where: { digestId: digest.id },
    create: { digestId: digest.id, channel: "discord", status: "pending" },
    update: {},
  });

  return NextResponse.json({ ok: true, digestId: digest.id });
}
