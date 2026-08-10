/**
 * Source expansion — 2026-08-10.
 *
 * seed.ts is the v1 bootstrap (2026-05-28) and only sets fields on CREATE, so it
 * can't repair rows that already exist with a bad ref. This script does both:
 * fixes the broken/blank refs, then upserts the new sources.
 *
 * Every handle below was verified live against IG business_discovery before
 * being written here — none are guesses. Sourced from Julie's Instagram
 * following export (331 accounts, 2026-08-10) plus researched national accounts.
 *
 * Rationale (see analyst.py): the 2026-08-10 retune ranks for GLOBAL LEGIBILITY,
 * so grocery/big-box and viral-finds accounts became the highest-value sources.
 * The 30-day store-rotation rule also exempts grocery, so those sources carry
 * the weeks when the bakeries are on cooldown.
 *
 *   npx tsx prisma/expand-sources.ts
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Existing rows whose ref was wrong or never filled in.
const FIXES: { slug: string; ref?: string; enabled?: boolean; why: string }[] = [
  { slug: "hmart", ref: "hmartofficial", why: "ref was 'hmart' which does not resolve; @hmartofficial is the real account (410k)" },
  { slug: "drip-society", ref: "atxdripsociety", enabled: true, why: "handle found in following export; verified 676 followers, Leander specialty coffee" },
  { slug: "dame-otro", ref: "dame.otro", enabled: true, why: "handle found in following export; organic sourdough, Lakeline Farmers Market Sat" },
  { slug: "costco-buys", ref: "costcobuys", enabled: true, why: "verified 1.23M viral Costco finds account" },
  { slug: "costco-hot-finds", ref: "costcohotfinds", enabled: true, why: "verified 3.54M, the largest Costco finds account" },
  // Do NOT point this at @jujustable — that account is a Black-owned Boston
  // business, not the Austin pop-up. Wrong-business risk, so park it disabled
  // until the correct ATX handle is confirmed.
  { slug: "jujustable", enabled: false, why: "@jujustable.atx does not resolve and @jujustable is a different (Boston) business" },
];

type New = {
  slug: string;
  name: string;
  type: "ig_business" | "grocery_aggregator";
  ref: string;
  slot: "growth" | "authority" | "income";
  kind: "national_chain" | "local" | "grocery" | "aggregator";
  area?: string;
};

const NEW_SOURCES: New[] = [
  // ---- Grocery / big-box: exempt from the 30-day store-rotation cooldown ----
  { slug: "target", name: "Target", type: "grocery_aggregator", ref: "target", slot: "growth", kind: "grocery", area: "National" },
  { slug: "walmart", name: "Walmart", type: "grocery_aggregator", ref: "walmart", slot: "growth", kind: "grocery", area: "National" },
  { slug: "trader-joes", name: "Trader Joe's", type: "grocery_aggregator", ref: "traderjoes", slot: "growth", kind: "grocery", area: "National" },
  { slug: "whole-foods", name: "Whole Foods", type: "grocery_aggregator", ref: "wholefoods", slot: "growth", kind: "grocery", area: "National" },
  { slug: "aldi", name: "Aldi USA", type: "grocery_aggregator", ref: "aldiusa", slot: "growth", kind: "grocery", area: "National" },
  { slug: "sprouts", name: "Sprouts Farmers Market", type: "grocery_aggregator", ref: "sprouts", slot: "growth", kind: "grocery", area: "National" },
  { slug: "sams-club", name: "Sam's Club", type: "grocery_aggregator", ref: "samsclub", slot: "growth", kind: "grocery", area: "National" },
  { slug: "world-market", name: "World Market", type: "grocery_aggregator", ref: "worldmarket", slot: "growth", kind: "grocery", area: "National" },
  { slug: "fresh-market", name: "The Fresh Market", type: "grocery_aggregator", ref: "thefreshmarket", slot: "growth", kind: "grocery", area: "National" },
  { slug: "natural-grocers", name: "Natural Grocers", type: "grocery_aggregator", ref: "naturalgrocers", slot: "growth", kind: "grocery", area: "National" },
  { slug: "central-market", name: "Central Market", type: "grocery_aggregator", ref: "central_market", slot: "growth", kind: "grocery", area: "Texas" },
  { slug: "mt-supermarket", name: "MT Supermarket", type: "grocery_aggregator", ref: "mtsupermarket", slot: "growth", kind: "grocery", area: "Austin (international grocery)" },
  { slug: "jds-supermarkets", name: "JD's Supermarkets", type: "grocery_aggregator", ref: "jdssupermarkets", slot: "growth", kind: "grocery", area: "Texas (Hispanic / Mediterranean / halal)" },
  { slug: "randalls", name: "Randalls", type: "grocery_aggregator", ref: "randalls_stores", slot: "growth", kind: "grocery", area: "Austin" },
  { slug: "ikea", name: "IKEA", type: "grocery_aggregator", ref: "ikea", slot: "growth", kind: "grocery", area: "National (Swedish food market)" },

  // ---- Viral-finds accounts: highest-value for globally legible items ----
  { slug: "traderjoes-list", name: "Trader Joe's List", type: "grocery_aggregator", ref: "traderjoeslist", slot: "growth", kind: "aggregator", area: "National" },
  { slug: "traderjoes-obsessed", name: "Trader Joe's Obsessed", type: "grocery_aggregator", ref: "traderjoesobsessed", slot: "growth", kind: "aggregator", area: "National" },
  { slug: "snackolator", name: "Snackolator", type: "grocery_aggregator", ref: "snackolator", slot: "growth", kind: "aggregator", area: "National" },
  { slug: "candy-hunting", name: "Candy Hunting", type: "grocery_aggregator", ref: "candyhunting", slot: "growth", kind: "aggregator", area: "National" },
  { slug: "markie-devo", name: "Markie Devo", type: "grocery_aggregator", ref: "markie_devo", slot: "growth", kind: "aggregator", area: "National" },
  { slug: "junk-food-aisle", name: "The Junk Food Aisle", type: "grocery_aggregator", ref: "thejunkfoodaisle", slot: "growth", kind: "aggregator", area: "National" },
  { slug: "junkbanter", name: "Junkbanter", type: "grocery_aggregator", ref: "junkbanter", slot: "growth", kind: "aggregator", area: "National" },
  { slug: "daily-food-feed", name: "Daily Food Feed", type: "grocery_aggregator", ref: "dailyfoodfeed", slot: "growth", kind: "aggregator", area: "National" },
  { slug: "foodbeast", name: "Foodbeast", type: "grocery_aggregator", ref: "foodbeast", slot: "growth", kind: "aggregator", area: "National" },

  // ---- Global dessert/drink chains: recognizable item, local pickup ----
  { slug: "85c-ig", name: "85°C Bakery Cafe (IG)", type: "ig_business", ref: "85cbakerycafe", slot: "growth", kind: "national_chain", area: "National" },
  { slug: "paris-baguette", name: "Paris Baguette", type: "ig_business", ref: "parisbaguette_usa", slot: "growth", kind: "national_chain", area: "National" },
  { slug: "kungfu-tea", name: "Kung Fu Tea", type: "ig_business", ref: "kungfuteausa", slot: "growth", kind: "national_chain", area: "National" },
  { slug: "meet-fresh", name: "Meet Fresh", type: "ig_business", ref: "meetfreshusa", slot: "growth", kind: "national_chain", area: "National" },
  { slug: "sharetea", name: "Sharetea", type: "ig_business", ref: "sharetea", slot: "growth", kind: "national_chain", area: "National" },
  { slug: "junbi-brand", name: "Junbi (brand)", type: "ig_business", ref: "junbimatcha", slot: "growth", kind: "national_chain", area: "National" },

  // ---- Packaged brand: the Angel Hair bar was her best-performing post ----
  { slug: "meronne", name: "Meronne Chocolate", type: "ig_business", ref: "meronnechocolate", slot: "growth", kind: "national_chain", area: "National (sold at Target)" },

  // ---- Local ATX: kept, but they now earn a slot on the ITEM, not on being cute ----
  { slug: "rocheli", name: "Rocheli Patisserie", type: "ig_business", ref: "rocheli_patisserie", slot: "income", kind: "local", area: "ATX" },
  { slug: "coffeyeh", name: "Coffeyeh ATX", type: "ig_business", ref: "coffeyeh.atx", slot: "income", kind: "local", area: "Cedar Park" },
  { slug: "tiny-pies", name: "Tiny Pies", type: "ig_business", ref: "tinypies", slot: "income", kind: "local", area: "Austin" },
  { slug: "quacks", name: "Quack's Bakery", type: "ig_business", ref: "quacksbakery", slot: "income", kind: "local", area: "Austin (Best Bakery 2026)" },
  { slug: "lick-ice-creams", name: "Lick Honest Ice Creams", type: "ig_business", ref: "lickicecreams", slot: "income", kind: "local", area: "Austin" },
  { slug: "soup-green-buffet", name: "Soup Green Buffet", type: "ig_business", ref: "soupgreenbuffet", slot: "income", kind: "local", area: "ATX" },
  { slug: "sfc-farmers-market", name: "SFC Farmers Market", type: "ig_business", ref: "sfcfarmersmarket", slot: "income", kind: "local", area: "Austin (Sat 9-1)" },
];

async function main() {
  console.log("--- fixing existing sources ---");
  for (const { slug, why, ...patch } of FIXES) {
    const existing = await prisma.source.findUnique({ where: { slug } });
    if (!existing) {
      console.log(`  ${slug}: SKIPPED (no such source)`);
      continue;
    }
    await prisma.source.update({ where: { slug }, data: patch });
    console.log(`  ${slug}: ${JSON.stringify(patch)}  // ${why}`);
  }

  console.log("\n--- upserting new sources ---");
  let created = 0;
  let updated = 0;
  for (const s of NEW_SOURCES) {
    const before = await prisma.source.findUnique({ where: { slug: s.slug } });
    await prisma.source.upsert({
      where: { slug: s.slug },
      update: { ref: s.ref, name: s.name, type: s.type, kind: s.kind, slot: s.slot, area: s.area },
      create: { ...s, enabled: true },
    });
    before ? updated++ : created++;
    console.log(`  ${before ? "updated" : "created"}  ${s.slug.padEnd(22)} @${s.ref}`);
  }

  const total = await prisma.source.count({ where: { enabled: true } });
  console.log(`\ncreated ${created}, updated ${updated}. ${total} sources now enabled.`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
