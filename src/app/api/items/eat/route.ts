import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// POST /api/items/eat — an "I'd eat this" tally mark from anyone, togglable:
// {name} adds one, {name, undo: true} removes one. Public by design; it's
// social proof, not calibration. Votes are only accepted for treats that
// exist, and the client keeps one-per-browser via localStorage.
const norm = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean).join(" ");

export async function POST(req: NextRequest) {
  let body: { name?: unknown; undo?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  const { name, undo } = body;
  if (typeof name !== "string" || !name.trim() || name.length > 200) {
    return NextResponse.json({ error: "name (string, <=200 chars) required" }, { status: 400 });
  }
  const normalized = norm(name);
  const exists = await prisma.item.findFirst({ where: { normalizedName: normalized }, select: { id: true } });
  if (!exists) {
    return NextResponse.json({ error: `no item matching '${name}'` }, { status: 404 });
  }
  if (undo === true) {
    await prisma.$executeRawUnsafe(
      `DELETE FROM "VisitorVote" WHERE id IN (
         SELECT id FROM "VisitorVote" WHERE "normalizedName" = $1 AND kind = 'eat' LIMIT 1
       )`,
      normalized,
    );
  } else {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "VisitorVote" ("normalizedName", kind) VALUES ($1, 'eat')`,
      normalized,
    );
  }
  const rows = await prisma.$queryRawUnsafe<{ n: bigint }[]>(
    `SELECT count(*) AS n FROM "VisitorVote" WHERE "normalizedName" = $1 AND kind = 'eat'`,
    normalized,
  );
  return NextResponse.json({ ok: true, count: Number(rows[0]?.n ?? 0) });
}
