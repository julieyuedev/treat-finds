// Austin food feeds to fill the empty lanes. Every handle below was verified
// through Business Discovery (follower and post counts came back), so none of
// these are guesses. Added disabled so nothing enters the pool until Julie
// approves each one in Backstage.
//
// Citywide media accounts get no lane: they post finds from all over town, so
// the lane has to be decided per item by the analyst, not inherited from the
// feed. Only accounts tied to one place carry a lane.
import { PrismaClient } from "@prisma/client";

const p = new PrismaClient();

const SOURCES = [
  { slug: "atasteofkoko", name: "A Taste of Koko", ref: "atasteofkoko", kind: "aggregator", lane: null, area: "Austin (citywide, 215k)" },
  { slug: "austinfoodmagazine", name: "Austin Food Magazine", ref: "austinfoodmagazine", kind: "aggregator", lane: null, area: "Austin (citywide, 143k)" },
  { slug: "austinfoodstagram", name: "Austin Foodstagram", ref: "austinfoodstagram", kind: "aggregator", lane: null, area: "Austin (citywide, 129k)" },
  { slug: "domainnorthside", name: "Domain Northside", ref: "domainnorthside", kind: "aggregator", lane: "domain", area: "The Domain (35k)" },
  { slug: "thedomainaustin", name: "The Domain Austin", ref: "thedomainaustin", kind: "aggregator", lane: "domain", area: "The Domain (28k)" },
  { slug: "austinnightmarket", name: "Austin Night Market", ref: "austinnightmarket", kind: "aggregator", lane: "wildcard", area: "ATX Asian night market" },
  { slug: "asianworldnightmarket", name: "Asian World Night Market", ref: "asianworldnightmarket", kind: "aggregator", lane: "wildcard", area: "ATX Asian night market" },
];

let added = 0;
for (const s of SOURCES) {
  const existing = await p.source.findUnique({ where: { slug: s.slug }, select: { id: true } });
  if (existing) {
    console.log(`  skip (exists)  ${s.name}`);
    continue;
  }
  await p.source.create({
    data: { ...s, type: "ig_business", enabled: false, discovered: false },
  });
  console.log(`  added          ${s.name.padEnd(26)} lane=${s.lane ?? "(per item)"}`);
  added++;
}
console.log(`\n${added} added, all disabled pending review`);
await p.$disconnect();
