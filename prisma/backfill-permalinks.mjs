// One-off: put the source links back on the current ticket.
//
// The ranker stopped copying permalink through as the prompt grew, so the
// 2026-08-19 digest was written without any. The links were never lost, only
// dropped in transit, so they are recovered from the Item history by matching
// the candidate name. Future runs fill these in the runner instead.
import { PrismaClient } from "@prisma/client";

const p = new PrismaClient();
const dryRun = !process.argv.includes("--write");

const digest = await p.digest.findFirst({ orderBy: { runDate: "desc" } });
if (!digest) {
  console.log("no digest found");
  process.exit(0);
}

const candidates = digest.candidates ?? [];
const names = candidates.map((c) => (c.name ?? "").trim().toLowerCase());

const items = await p.item.findMany({
  where: { normalizedName: { in: names } },
  select: {
    normalizedName: true,
    permalink: true,
    imageUrl: true,
    lastSeenAt: true,
    source: { select: { name: true } },
  },
  orderBy: { lastSeenAt: "desc" },
});

const byName = new Map();
for (const i of items) if (!byName.has(i.normalizedName)) byName.set(i.normalizedName, i);

let filled = 0;
const patched = candidates.map((c) => {
  const key = (c.name ?? "").trim().toLowerCase();
  const hit = byName.get(key);
  if (!hit) {
    console.log(`  no match   ${c.name}`);
    return c;
  }
  if (c.permalink) {
    console.log(`  has link   ${c.name}`);
    return c;
  }
  if (!hit.permalink) {
    console.log(`  no link    ${c.name}  (stored under ${hit.source.name}, none recorded)`);
    return c;
  }
  filled++;
  console.log(`  filled     ${c.name}`);
  console.log(`             ${hit.source.name} -> ${hit.permalink}`);
  return { ...c, permalink: hit.permalink, image_url: c.image_url || hit.imageUrl || "" };
});

console.log(`\n${filled} of ${candidates.length} candidates given a source link`);

if (dryRun) {
  console.log("dry run — pass --write to save");
} else if (filled > 0) {
  await p.digest.update({ where: { id: digest.id }, data: { candidates: patched } });
  console.log("saved");
} else {
  console.log("nothing to save");
}

await p.$disconnect();
