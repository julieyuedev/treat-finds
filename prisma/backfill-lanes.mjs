// One-off: give every existing source a lane.
//
// Lanes describe how far Julie has to travel, which is what decides whether an
// episode gets filmed. Assigned from kind plus the free-form area note, since
// that is all the data the sources carry today. Anything ambiguous is left null
// for her to set in Backstage rather than guessed at.
import { PrismaClient } from "@prisma/client";

const p = new PrismaClient();

const WILDCARD = /(pop-?up|night market|farmers? market|food truck|festival|market \()/i;
const NEARBY = /(cedar park|lakeline|leander|brushy creek)/i;
const DOMAIN = /(domain|north austin|arboretum|braker|burnet)/i;
const DOWNTOWN = /(downtown|east austin|east side|south congress|soco|rainey|6th)/i;

function laneFor({ kind, area, name }) {
  const hay = `${area ?? ""} ${name ?? ""}`;
  if (WILDCARD.test(hay)) return "wildcard";
  if (kind === "grocery" || kind === "aggregator") return "aisle";
  if (kind === "national_chain") return "aisle";
  if (DOMAIN.test(hay)) return "domain";
  if (DOWNTOWN.test(hay)) return "downtown";
  if (NEARBY.test(hay)) return "nearby";
  if (kind === "local") return "nearby";
  return null;
}

const sources = await p.source.findMany({
  where: { discovered: false },
  select: { id: true, name: true, kind: true, area: true, lane: true },
});

const counts = {};
let changed = 0;
for (const s of sources) {
  const lane = laneFor(s);
  counts[lane ?? "(unset)"] = (counts[lane ?? "(unset)"] ?? 0) + 1;
  if (lane && lane !== s.lane) {
    await p.source.update({ where: { id: s.id }, data: { lane } });
    changed++;
  }
}

console.log(`${sources.length} sources, ${changed} updated`);
for (const [lane, n] of Object.entries(counts).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${lane.padEnd(10)} ${n}`);
}
await p.$disconnect();
