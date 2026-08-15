import Link from "next/link";
import { prisma } from "@/lib/prisma";
import type { Candidate } from "@/lib/types";
import { Printer, type Pick } from "./Printer";

export const dynamic = "force-dynamic";

// Same emoji mapping as the digest cards. Kept here rather than shared because
// the two views will drift: the public deck is getting its own categories.
function artFor(name: string, hook: string): string {
  const t = `${name} ${hook}`.toLowerCase();
  const map: [RegExp, string][] = [
    [/dumpling|bao|bun/, "🥟"], [/corn ?dog|hot ?dog|sausage/, "🌭"],
    [/mooncake|moon cake/, "🥮"], [/donut|doughnut/, "🍩"], [/croissant|pastry|danish/, "🥐"],
    [/cheesecake|cake|tiramisu/, "🍰"], [/cookie|biscuit/, "🍪"], [/ice ?cream|gelato|soft serve/, "🍦"],
    [/mochi|daifuku/, "🍡"], [/bread|toast|loaf/, "🍞"], [/chip|cracker|snack/, "🥨"],
    [/milk|latte|coffee|americano/, "☕"], [/tea|slush|boba|lemonade|drink/, "🧋"],
    [/choco/, "🍫"], [/peach|mango|berry|strawberry|fruit/, "🍑"], [/pie|tart/, "🥧"],
    [/popcorn|bucket/, "🍿"], [/candy|gummy|sweet/, "🍬"], [/noodle|ramen|buldak/, "🍜"],
  ];
  for (const [re, e] of map) if (re.test(t)) return e;
  return "🍥";
}

export default async function SpinPage() {
  // The printer draws from EVERY run's candidates, not just the current
  // ticket: two un-crossed treats is a boring gacha. Deduped by normalized
  // name, newest run wins.
  const digests = await prisma.digest.findMany({ orderBy: { runDate: "desc" } });

  const norm = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean).join(" ");
  const produced = new Set(
    (
      await prisma.item.findMany({
        where: { NOT: { producedAt: null } },
        select: { normalizedName: true },
      })
    ).map((i) => i.normalizedName),
  );

  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  for (const d of digests) {
    for (const c of ((d.candidates as unknown as Candidate[]) ?? []).filter(Boolean)) {
      const k = norm(c.name);
      if (seen.has(k) || produced.has(k)) continue;
      seen.add(k);
      candidates.push(c);
    }
  }

  // Already-filmed items are excluded: the point is deciding what's next.
  const picks: Pick[] = candidates
    .map((c) => ({
      name: c.name,
      source: (c.sources?.[0] ?? "unknown").replace(/\s*\(ig\)\s*$/i, ""),
      blurb: c.blurb || c.hook,
      emoji: artFor(c.name, c.hook),
    }));

  return (
    <main className="mx-auto max-w-2xl px-4 py-7 sm:px-6">
      <header className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="tkt-outline font-slab text-[25px] tracking-[0.06em] sm:text-4xl">WHAT SHOULD I GET?</h1>
        <Link href="/" className="font-mono text-[11px] uppercase tracking-widest text-tkt-deep/60 underline decoration-dotted hover:text-tkt-deep">
          back to the ticket
        </Link>
      </header>
      <div className="tkt-stage">
        <Printer picks={picks} />
      </div>
    </main>
  );
}
