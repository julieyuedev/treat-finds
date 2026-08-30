/**
 * Seed candidate Austin-area sources for the discovery queue.
 *
 * Every row lands disabled and flagged `discovered`, so nothing here costs a
 * Haiku call or reaches a ticket until Julie approves it in Backstage. The
 * handles are best guesses from the shop names; only `crescent_city_flavor`
 * was confirmed from a published source. verify-candidates.mjs resolves each
 * one against Instagram Business Discovery and reports which are real, which
 * is the only way to tell a working handle from a plausible-looking one.
 *
 *   node prisma/add-discovery-candidates.mjs
 *
 * Idempotent: re-running skips slugs that already exist.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// lane drives how far the ticket implies she has to travel. Markets and
// pop-ups are wildcard because they exist on one day a week.
const CANDIDATES = [
  // --- East and central Austin -------------------------------------------
  { slug: "cake-and-spoon", name: "Cake & Spoon", ref: "cakeandspoon", area: "East Austin", lane: "nearby" },
  { slug: "rockman-bakeshop", name: "Rockman Coffee + Bakeshop", ref: "rockmancoffee", area: "East Austin", lane: "nearby" },
  { slug: "sugarwolf", name: "Sugarwolf Bakery", ref: "sugarwolfbakery", area: "East Austin", lane: "nearby" },
  { slug: "comadre-panaderia", name: "Comadre Panaderia", ref: "comadrepanaderia", area: "East Austin (pan dulce)", lane: "nearby" },
  { slug: "paperboy-east", name: "Paperboy East", ref: "paperboyaustin", area: "East Austin", lane: "nearby" },
  { slug: "ciccio-bomba", name: "Ciccio Bomba", ref: "cicciobomba", area: "Austin (bomboloni)", lane: "nearby" },
  { slug: "sour-duck", name: "Sour Duck Market", ref: "sourduckmarket", area: "East Austin", lane: "nearby" },
  { slug: "joes-bakery", name: "Joe's Bakery", ref: "joesbakeryaustin", area: "East Austin (est. 1962)", lane: "nearby" },

  // --- Cedar Park / Leander / Round Rock ----------------------------------
  { slug: "austin-michelles", name: "Austin Michelle's Patisserie", ref: "austinmichellespatisserie", area: "Cedar Park", lane: "nearby" },
  { slug: "basil-flower", name: "Basil Flower Patisserie", ref: "basilflowerpatisserie", area: "Cedar Park", lane: "nearby" },
  { slug: "bloom-bakery", name: "The Bloom Bakery", ref: "thebloombakery1", area: "Leander", lane: "nearby" },
  { slug: "sweetest-cookie", name: "Sweetest Cookie", ref: "sweetestcookie", area: "Leander", lane: "nearby" },
  { slug: "boba-cucue", name: "Boba CuCue", ref: "bobacucue", area: "Leander (opened 2025)", lane: "nearby" },
  { slug: "knotty-nice", name: "Knotty Nice Bakery", ref: "knottynicebakery", area: "Round Rock, sells at Mueller", lane: "nearby" },
  { slug: "austin-pie-house", name: "Austin Pie House", ref: "austinpiehouse", area: "Cedar Park (by appointment)", lane: "nearby" },

  // --- Farmers markets ----------------------------------------------------
  { slug: "crescent-city-flavor", name: "Crescent City Flavor", ref: "crescent_city_flavor", area: "Mueller market (confirmed handle)", lane: "wildcard" },
  { slug: "stroop-club", name: "Stroop Club", ref: "stroopclub", area: "Mueller market", lane: "wildcard" },
  { slug: "tfm-mueller", name: "Texas Farmers Market at Mueller", ref: "texasfarmersmarket", area: "Mueller, Sundays, 120+ vendors", lane: "wildcard" },
  { slug: "barton-creek-market", name: "Barton Creek Farmers Market", ref: "bartoncreekfarmersmarket", area: "Barton Creek, Saturdays", lane: "wildcard" },

  // --- Asian dessert ------------------------------------------------------
  { slug: "bom-bakeshop", name: "Bom Bakeshop", ref: "bombakeshop", area: "Austin (mochi donut pop-up)", lane: "wildcard" },
  { slug: "be-more-pacific", name: "Be More Pacific", ref: "bemorepacificatx", area: "North Austin (halo halo)", lane: "nearby" },
];

const existing = new Set(
  (await prisma.source.findMany({ select: { slug: true } })).map((s) => s.slug),
);

let added = 0;
for (const c of CANDIDATES) {
  if (existing.has(c.slug)) {
    console.log(`  skip   ${c.slug} (already a source)`);
    continue;
  }
  await prisma.source.create({
    data: {
      slug: c.slug,
      name: c.name,
      type: "ig_business",
      ref: c.ref,
      kind: "local",
      area: c.area,
      lane: c.lane,
      enabled: false,
      discovered: true,
    },
  });
  console.log(`  added  ${c.slug.padEnd(24)} @${c.ref}`);
  added++;
}

console.log(`\n${added} candidate(s) added, disabled and unverified.`);
await prisma.$disconnect();
