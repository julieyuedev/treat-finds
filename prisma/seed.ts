import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Julie's v1 source list (2026-05-28). Entries marked `enabled: false` have a
// handle/URL I couldn't confirm without a live check — flip them on once the
// `note` is resolved. The runner skips disabled sources, so a wrong guess can't
// break a run.
type Seed = {
  slug: string;
  name: string;
  type: "website" | "ig_business" | "grocery_aggregator" | "place";
  ref: string;
  url?: string;
  slot?: "growth" | "authority" | "income";
  kind?: "national_chain" | "local" | "grocery" | "aggregator";
  area?: string;
  enabled?: boolean;
  note?: string;
};

const SOURCES: Seed[] = [
  // ---- National bakery/treat chains: monitor via website (richer than IG) ----
  { slug: "tous-les-jours", name: "Tous les Jours", type: "website", ref: "https://www.tlj.com", url: "https://www.tlj.com", slot: "growth", kind: "national_chain", note: "Confirm the new/seasonal menu page URL." },
  { slug: "85c-bakery", name: "85°C Bakery Cafe", type: "website", ref: "https://www.85cbakerycafe.com", url: "https://www.85cbakerycafe.com", slot: "growth", kind: "national_chain" },
  { slug: "mochinut", name: "Mochinut", type: "website", ref: "https://mochinut.com", url: "https://mochinut.com", slot: "growth", kind: "national_chain" },
  { slug: "beard-papa", name: "Beard Papa's", type: "website", ref: "https://www.beardpapas.com", url: "https://www.beardpapas.com", slot: "growth", kind: "national_chain" },
  { slug: "la-madeleine", name: "la Madeleine", type: "website", ref: "https://www.lamadeleine.com", url: "https://www.lamadeleine.com", slot: "growth", kind: "national_chain" },
  { slug: "junbi", name: "Junbi", type: "website", ref: "https://junbi.com", url: "https://junbi.com", slot: "income", kind: "national_chain", note: "Watch for solid treats (currently mostly matcha/drinks)." },
  { slug: "whipped", name: "Whipped", type: "website", ref: "", slot: "income", kind: "local", enabled: false, note: "Confirm which 'Whipped' — website or IG @handle." },

  // ---- Local independents (Cedar Park / Lakeline): monitor via IG ----
  { slug: "cure-coffee-bakery", name: "Cure Coffee Bakery", type: "ig_business", ref: "", slot: "income", kind: "local", area: "Cedar Park / Lakeline", enabled: false, note: "Confirm IG @handle (must be a public business/creator account)." },

  // ---- Chain IG accounts (caption-level seasonal pushes the website misses) ----
  { slug: "tlj-ig", name: "Tous les Jours (IG)", type: "ig_business", ref: "touslesjoursusa", slot: "growth", kind: "national_chain" },
  { slug: "beardpapas-ig", name: "Beard Papa's (IG)", type: "ig_business", ref: "beardpapas", slot: "growth", kind: "national_chain" },

  // ---- Grocery ----
  { slug: "heb", name: "H-E-B (IG)", type: "ig_business", ref: "heb", slot: "growth", kind: "grocery", area: "HEB Plus Lakeline" },
  { slug: "heb-web", name: "H-E-B (web)", type: "website", ref: "https://www.heb.com", url: "https://www.heb.com", slot: "growth", kind: "grocery", enabled: false, note: "HEB site has no clean Lakeline new-arrivals feed — leave off unless a usable page is found." },
  { slug: "costco-ig", name: "Costco (IG)", type: "ig_business", ref: "costco", slot: "growth", kind: "grocery" },
  { slug: "hmart", name: "H Mart (IG)", type: "ig_business", ref: "hmart", slot: "growth", kind: "grocery", note: "Lesser priority." },

  // ---- Grocery finds-accounts (where the viral treat signal actually lives) ----
  { slug: "costco-hot-finds", name: "Costco Hot Finds", type: "grocery_aggregator", ref: "costcohotfinds", slot: "growth", kind: "aggregator", enabled: false, note: "Verify handle resolves via Business Discovery." },
  { slug: "costco-buys", name: "Costco Buys", type: "grocery_aggregator", ref: "costcobuys", slot: "growth", kind: "aggregator", enabled: false, note: "Verify handle resolves via Business Discovery." },
  { slug: "heb-finds", name: "HEB Finds", type: "grocery_aggregator", ref: "", slot: "growth", kind: "aggregator", enabled: false, note: "Find a popular public HEB-finds aggregator account and set the handle." },
];

async function main() {
  for (const s of SOURCES) {
    const { slug, note, enabled, ...rest } = s;
    await prisma.source.upsert({
      where: { slug },
      // Only set fields on create; don't clobber Julie's later edits on re-seed,
      // except keep slug-stable identity fields fresh.
      update: { name: rest.name, type: rest.type },
      create: { slug, enabled: enabled ?? true, ...rest },
    });
    const flag = enabled === false ? "  [disabled — needs confirm]" : "";
    console.log(`  ${slug}${flag}${note ? `  // ${note}` : ""}`);
  }
  console.log(`\nSeeded ${SOURCES.length} sources.`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
