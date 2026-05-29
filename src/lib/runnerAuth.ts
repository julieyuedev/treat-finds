import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

// Shared bearer-token auth for the runner-facing endpoints. Constant-time
// compare to avoid timing attacks.
export function checkRunnerAuth(req: NextRequest): boolean {
  const expected = process.env.RUNNER_SECRET;
  if (!expected) return false;
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}
