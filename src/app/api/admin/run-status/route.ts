import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { auth } from "@/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/admin/run-status — is the radar running right now?
//
// The runner lives in GitHub Actions, so GHA is the only source of truth for
// "in progress". Asking GitHub directly beats a flag in our own database: a
// crashed or cancelled job would leave a DB flag stuck on forever, whereas
// GitHub always knows what its own queue is doing.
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

// Everything GitHub reports before a run reaches a conclusion.
const LIVE = new Set(["queued", "in_progress", "requested", "waiting", "pending"]);

type GhRun = {
  id: number;
  status: string;
  conclusion: string | null;
  run_started_at: string;
  created_at: string;
  html_url: string;
};

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session && !authorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const pat = process.env.GITHUB_PAT;
  // Without a token we simply cannot know. Say so rather than reporting
  // "idle", which would be a confident lie.
  if (!pat) return NextResponse.json({ known: false, running: false, runs: [] });

  const res = await fetch(
    "https://api.github.com/repos/julzcreations/treat-finds/actions/workflows/runner.yml/runs?per_page=10",
    {
      headers: {
        authorization: `Bearer ${pat}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
      },
      cache: "no-store",
    },
  );

  if (!res.ok) {
    return NextResponse.json({ known: false, running: false, runs: [], error: `GitHub said ${res.status}` });
  }

  const body = (await res.json()) as { workflow_runs?: GhRun[] };
  const all = body.workflow_runs ?? [];
  const now = Date.now();

  const live = all
    .filter((r) => LIVE.has(r.status))
    .map((r) => {
      const started = new Date(r.run_started_at || r.created_at).getTime();
      return {
        id: r.id,
        status: r.status,
        startedAt: r.run_started_at || r.created_at,
        elapsedSec: Math.max(0, Math.round((now - started) / 1000)),
        url: r.html_url,
      };
    })
    .sort((a, b) => a.elapsedSec - b.elapsedSec);

  const finished = all.find((r) => !LIVE.has(r.status));

  return NextResponse.json({
    known: true,
    running: live.length > 0,
    runs: live,
    last: finished
      ? { id: finished.id, conclusion: finished.conclusion, finishedAt: finished.run_started_at, url: finished.html_url }
      : null,
  });
}
