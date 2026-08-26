import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { resolveProduced } from "@/lib/treatName";
import type { Candidate } from "@/lib/types";
import { FilmMode } from "./FilmMode";
import { Printer, type Pick } from "./Printer";
import type { TreatKind } from "./TreatIcon";

export const dynamic = "force-dynamic";

// Keyword-matched treat kind for the custom icon set (TreatIcon.tsx).
function artFor(name: string, hook: string): TreatKind {
  const t = `${name} ${hook}`.toLowerCase();
  const map: [RegExp, TreatKind][] = [
    [/dumpling|bao|bun/, "dumpling"], [/corn ?dog|hot ?dog|sausage/, "corndog"],
    [/mooncake|moon cake/, "mooncake"], [/donut|doughnut/, "donut"], [/croissant|pastry|danish/, "croissant"],
    [/cinnamon ?roll|cinnamon ?bun/, "cinnamonroll"],
    [/cheesecake|cake|tiramisu|roll/, "cake"], [/cookie|biscuit/, "cookie"], [/ice ?cream|gelato|soft serve/, "icecream"],
    [/mochi|daifuku|dango/, "mochi"], [/bread|toast|loaf/, "bread"], [/chip|cracker|snack|pretzel/, "pretzel"],
    [/soda|cola|sparkling|fizz/, "soda"], [/milk tea|boba|slush|lemonade|drink|juice/, "boba"], [/latte|coffee|americano|espresso|milk/, "coffee"],
    [/choco/, "chocolate"], [/peach|mango|berry|strawberry|fruit|melon/, "fruit"], [/pie|tart/, "pie"],
    [/popcorn|bucket/, "popcorn"], [/candy|gummy|sweet/, "candy"], [/sticky rice|rice/, "rice"], [/noodle|ramen|buldak/, "noodles"],
  ];
  for (const [re, k] of map) if (re.test(t)) return k;
  return "swirl";
}

// Longest phrase the stamp holds on one line at its smallest rendered size.
// "not worth it" is 12 and was the previous widest; this leaves headroom
// without letting a pasted sentence blow the receipt open.
const MAX_STAMP = 24;

export default async function SpinPage({
  searchParams,
}: {
  searchParams?: { stamp?: string };
}) {
  // Series logic (2026-08-15): the printer picks ONLY from the current
  // order ticket, minus what's been served. Every episode's pick is a line
  // the viewer can find and watch get crossed off the same list.
  const digest = await prisma.digest.findFirst({ orderBy: { runDate: "desc" } });

  // Resolved through the shared matcher rather than a plain normalized-name
  // lookup: a cross-off recorded against a fuzzily-matched row would otherwise
  // never be seen here, and the treat could never leave the printer's pool.
  const producedRows = await prisma.item.findMany({
    where: { NOT: { producedAt: null } },
    select: { name: true, normalizedName: true },
  });

  const all = ((digest?.candidates as unknown as Candidate[]) ?? []).filter(Boolean);
  const produced = resolveProduced(all.map((c) => c.name), producedRows);
  const candidates = all.filter((c) => !produced.has(c.name));

  // Already-filmed items are excluded: the point is deciding what's next.
  // Filming override: /treats-printer?stamp=worth+the+wait puts one phrase on
  // the stamp for a shoot. Some episodes earn a verdict the generic pool
  // cannot say, and hardcoding an episode's words into the app would leave
  // them there forever. Nothing here reaches a visitor who does not pass the
  // param, and the rotation is untouched without it.
  const stampOverride = (searchParams?.stamp ?? "").trim().slice(0, MAX_STAMP).toLowerCase() || undefined;

  const picks: Pick[] = candidates
    .map((c) => ({
      name: c.name,
      source: (c.sources?.[0] ?? "unknown").replace(/\s*\(ig\)\s*$/i, ""),
      blurb: c.blurb || c.hook,
      icon: artFor(c.name, c.hook),
    }));

  return (
    <main className="mx-auto flex min-h-[100svh] max-w-2xl flex-col px-4 py-7 sm:px-6">
      {/* Double-tap this header to strip the page for filming. */}
      <FilmMode>
        <header className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h1 className="tkt-outline w-fit font-slab text-[21px] leading-[1.11] tracking-[0.05em] sm:text-3xl">WHAT SHOULD I GET?</h1>
          <Link href="/" className="font-mono text-[11px] uppercase tracking-widest text-tkt-deep/60 underline decoration-dotted hover:text-tkt-deep">
            back to the ticket
          </Link>
        </header>
      </FilmMode>
      {/* On phones the cloth floats in the middle of the viewport; on wider
          screens it sits under the header as usual. */}
      <div className="flex flex-1 items-center pb-10 sm:pb-0">
        <div className="tkt-stage tkt-stage--table w-full">
          <Printer picks={picks} stampOverride={stampOverride} />
        </div>
      </div>
    </main>
  );
}
