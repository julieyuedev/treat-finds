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

// Recalibrated 2026-06-30: cuisine-agnostic + item-level. Target = small /
// independent / genuinely cute / good, with a HOOK (viral, new, or curiosity).
// Hunt cute cafes & coffee (incl. Vietnamese drip + matcha), indie bakeries &
// dessert, viral items at any small spot, pop-ups & market vendors, tiny indie
// restaurants. Local ATX (Cedar Park / Lakeline / Leander) is the core; a few
// national chains + grocery stay for high-reach viral finds (the HEB sando in
// Julie's Choo-vs-HEB showdown is exactly this). Handles marked enabled are ones
// Julie has tagged in her own reels or that were confirmed public; `enabled:false`
// ones still need a handle/URL confirmed — the runner skips them safely.
const SOURCES: Seed[] = [
  // ---- Local independent cute spots (the core — Cedar Park / Lakeline / Leander) ----
  { slug: "choo-sando", name: "Choo Sando & Omakase", type: "ig_business", ref: "choo_sando_omakase", slot: "income", kind: "local", area: "Burnet / ATX", note: "Viral strawberry fruit sando (her reach hit). Sushi/omakase venue, but the sando is the content." },
  { slug: "drip-society", name: "Drip Society", type: "ig_business", ref: "", slot: "income", kind: "local", area: "Leander", enabled: false, note: "Confirm IG @handle. Vietnamese coffee + salt bread + creative lattes." },
  { slug: "whipped", name: "Whipped", type: "ig_business", ref: "", slot: "income", kind: "local", area: "Austin / Leander", enabled: false, note: "Confirm @handle. Korean fatcarons (her resonance hit — 26 saves)." },
  { slug: "jujustable", name: "Juju's Table", type: "ig_business", ref: "jujustable.atx", slot: "income", kind: "local", area: "Cedar Park (pop-up, e.g. @ Junbi)", note: "Pop-up: corn/hojicha cookies, cruffin, black sesame roll, salt bread." },
  { slug: "junbi-cedarpark", name: "Junbi Cedar Park", type: "ig_business", ref: "junbicedarpark", slot: "income", kind: "local", area: "Cedar Park", note: "Matcha-forward cafe; hosts pop-ups." },
  { slug: "onue", name: "Onue Bakery", type: "ig_business", ref: "onuebakery", slot: "income", kind: "local", area: "ATX (Korean pop-up, Sat @ Arboretum)" },
  { slug: "saltery", name: "Saltery ATX", type: "ig_business", ref: "saltery.atx", slot: "income", kind: "local", area: "ATX (homebaker, salt-forward bakes)" },
  { slug: "omg-squee", name: "OMG Squee", type: "website", ref: "https://www.squeeclub.com", url: "https://www.squeeclub.com", slot: "income", kind: "local", area: "ATX (Asian-American desserts, GF): mochi donuts, macarons, taiyaki." },
  { slug: "dame-otro", name: "Dame Otro", type: "ig_business", ref: "", slot: "income", kind: "local", area: "Lakeline Farmers Market", enabled: false, note: "Confirm @handle (#dameotro). Sourdough cinnamon rolls (kinder bueno, mango coconut)." },
  { slug: "cookie-wookie", name: "Cookie Wookie", type: "ig_business", ref: "", slot: "income", kind: "local", area: "Cedar Park (home baker)", enabled: false, note: "Confirm @handle. Rotating Asian-flavor drops (matcha, taro, milk tea) — recurring-series gold." },
  { slug: "casa-costa", name: "Casa Costa Bake Shop", type: "ig_business", ref: "", slot: "income", kind: "local", area: "Leander", enabled: false, note: "Confirm @handle. Seasonal fruit tarts." },

  // ---- National cute/treat chains: monitor via website (richer than IG) ----
  { slug: "tous-les-jours", name: "Tous les Jours", type: "website", ref: "https://www.tlj.com", url: "https://www.tlj.com", slot: "growth", kind: "national_chain", area: "Lakeline", note: "Confirm the new/seasonal menu page URL." },
  { slug: "85c-bakery", name: "85°C Bakery Cafe", type: "website", ref: "https://www.85cbakerycafe.com", url: "https://www.85cbakerycafe.com", slot: "growth", kind: "national_chain" },
  { slug: "mochinut", name: "Mochinut", type: "website", ref: "https://mochinut.com", url: "https://mochinut.com", slot: "growth", kind: "national_chain" },
  { slug: "beard-papa", name: "Beard Papa's", type: "website", ref: "https://www.beardpapas.com", url: "https://www.beardpapas.com", slot: "growth", kind: "national_chain" },
  { slug: "la-madeleine", name: "la Madeleine", type: "website", ref: "https://www.lamadeleine.com", url: "https://www.lamadeleine.com", slot: "growth", kind: "national_chain" },

  // ---- Chain IG accounts (caption-level seasonal pushes the website misses) ----
  { slug: "tlj-ig", name: "Tous les Jours (IG)", type: "ig_business", ref: "touslesjoursusa", slot: "growth", kind: "national_chain" },
  { slug: "beardpapas-ig", name: "Beard Papa's (IG)", type: "ig_business", ref: "beardpapas", slot: "growth", kind: "national_chain" },

  // ---- Grocery (high-reach viral finds — the HEB sando lane) ----
  { slug: "heb", name: "H-E-B (IG)", type: "ig_business", ref: "heb", slot: "growth", kind: "grocery", area: "HEB Plus Lakeline" },
  { slug: "costco-ig", name: "Costco (IG)", type: "ig_business", ref: "costco", slot: "growth", kind: "grocery" },
  { slug: "hmart", name: "H Mart (IG)", type: "ig_business", ref: "hmart", slot: "growth", kind: "grocery", note: "Lesser priority." },

  // ---- Grocery finds-accounts (where the viral grocery signal actually lives) ----
  { slug: "costco-hot-finds", name: "Costco Hot Finds", type: "grocery_aggregator", ref: "costcohotfinds", slot: "growth", kind: "aggregator", enabled: false, note: "Verify handle resolves via Business Discovery." },
  { slug: "costco-buys", name: "Costco Buys", type: "grocery_aggregator", ref: "costcobuys", slot: "growth", kind: "aggregator", enabled: false, note: "Verify handle resolves via Business Discovery." },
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
