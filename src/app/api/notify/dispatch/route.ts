import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendDiscordDigest } from "@/lib/discord";
import type { Candidate, ConsensusCluster, DigestStats } from "@/lib/types";

export const runtime = "nodejs";

// Vercel Cron hits this shortly after each runner cycle. Drains pending digest
// Notifications to the Jellieglass Discord webhook. Also callable manually with
// the runner bearer token for testing.
async function dispatch(): Promise<NextResponse> {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  const appBaseUrl = process.env.APP_BASE_URL ?? "https://treats.julzcreations.com";
  if (!webhookUrl) {
    return NextResponse.json({ error: "discord_not_configured" }, { status: 500 });
  }

  const pending = await prisma.notification.findMany({
    where: { status: "pending" },
    include: { digest: true },
    take: 10,
  });

  let sent = 0;
  let failed = 0;

  for (const n of pending) {
    try {
      await sendDiscordDigest(webhookUrl, appBaseUrl, {
        id: n.digest.id,
        runDate: n.digest.runDate,
        summary: n.digest.summary,
        candidates: (n.digest.candidates as unknown as Candidate[]) ?? [],
        consensus: (n.digest.consensus as unknown as ConsensusCluster[]) ?? [],
        stats: (n.digest.stats as unknown as DigestStats) ?? null,
      });
      await prisma.notification.update({
        where: { id: n.id },
        data: { status: "sent", sentAt: new Date(), error: null },
      });
      sent += 1;
    } catch (err) {
      await prisma.notification.update({
        where: { id: n.id },
        data: { status: "failed", error: err instanceof Error ? err.message : String(err) },
      });
      failed += 1;
    }
  }

  return NextResponse.json({ ok: true, sent, failed, scanned: pending.length });
}

// Vercel Cron sends an x-vercel-cron header; also accept a bearer RUNNER_SECRET
// for manual testing.
function isAuthorized(req: NextRequest): boolean {
  if (req.headers.get("x-vercel-cron")) return true;
  const expected = process.env.RUNNER_SECRET;
  if (!expected) return false;
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return token === expected;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return dispatch();
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return dispatch();
}
