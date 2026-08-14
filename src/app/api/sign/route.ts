import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// GET  /api/sign — this week's initials (the line self-empties every Monday)
//                  plus the all-time signature count.
// POST /api/sign — add 2-3 letter initials. Public by design: signing the
//                  receipt is the point. Guardrails instead of auth: strict
//                  format, a small slur/profanity blocklist, and a weekly cap
//                  so a script can't flood the line.
const BLOCKED = new Set(["ASS", "FAG", "FUK", "FCK", "FKU", "KKK", "NGR", "NIG", "CUM", "DIK", "DCK", "COK", "SEX", "TIT", "HOE"]);
const WEEKLY_CAP = 300;

export async function GET() {
  try {
    const [rows, totalRows] = await Promise.all([
      prisma.$queryRawUnsafe<{ initials: string }[]>(
        `SELECT initials FROM "Signature" WHERE "createdAt" >= date_trunc('week', now()) ORDER BY id ASC LIMIT 60`,
      ),
      prisma.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*) AS n FROM "Signature"`),
    ]);
    return NextResponse.json({ week: rows.map((r) => r.initials), total: Number(totalRows[0]?.n ?? 0) });
  } catch {
    return NextResponse.json({ week: [], total: 0 });
  }
}

export async function POST(req: NextRequest) {
  let body: { initials?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  const raw = typeof body.initials === "string" ? body.initials.trim().toUpperCase() : "";
  if (!/^[A-Z]{2,3}$/.test(raw)) {
    return NextResponse.json({ error: "initials must be 2-3 letters" }, { status: 400 });
  }
  if (BLOCKED.has(raw)) {
    return NextResponse.json({ error: "not on this receipt" }, { status: 400 });
  }
  const countRows = await prisma.$queryRawUnsafe<{ n: bigint }[]>(
    `SELECT count(*) AS n FROM "Signature" WHERE "createdAt" >= date_trunc('week', now())`,
  );
  if (Number(countRows[0]?.n ?? 0) >= WEEKLY_CAP) {
    return NextResponse.json({ error: "the line is full this week" }, { status: 429 });
  }
  await prisma.$executeRawUnsafe(`INSERT INTO "Signature" (initials) VALUES ($1)`, raw);
  return NextResponse.json({ ok: true, initials: raw });
}
