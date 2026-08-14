import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { auth } from "@/auth";

export const runtime = "nodejs";

// POST /api/admin/trigger — dispatch a real radar run on GitHub Actions.
//
// The runner lives in GHA (Vercel can't run the Python), so "run now" is a
// workflow_dispatch call. Needs GITHUB_PAT in the Vercel env: a fine-grained
// token scoped to julzcreations/treat-finds with Actions read+write. Secret-
// gated because each run costs real API dollars.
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

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session && !authorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const pat = process.env.GITHUB_PAT;
  if (!pat) {
    return NextResponse.json(
      { error: "GITHUB_PAT is not set in Vercel — add a fine-grained token with Actions write for julzcreations/treat-finds." },
      { status: 501 },
    );
  }

  const res = await fetch(
    "https://api.github.com/repos/julzcreations/treat-finds/actions/workflows/runner.yml/dispatches",
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${pat}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
      },
      body: JSON.stringify({ ref: "master", inputs: { dry_run: "0" } }),
    },
  );

  if (res.status !== 204) {
    const text = await res.text();
    return NextResponse.json({ error: `GitHub said ${res.status}: ${text.slice(0, 200)}` }, { status: 502 });
  }
  return NextResponse.json({ dispatched: true });
}
