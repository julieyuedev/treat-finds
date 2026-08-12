import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { SLOTS, slotMeta, type Slot } from "@/lib/slots";
import type { Candidate, ConsensusCluster, DigestStats } from "@/lib/types";
import { CollapsibleList } from "./CollapsibleList";
import { CandidateActions } from "./CandidateActions";
import { CardArt } from "./CardArt";

export const dynamic = "force-dynamic";

function Tag({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <span
      className="rounded-full px-2 py-0.5 text-xs font-medium"
      style={{ backgroundColor: (color ?? "#9ca3af") + "22", color: color ?? "#6b7280" }}
    >
      {children}
    </span>
  );
}

function firstSentence(s: string | undefined): string {
  if (!s) return "";
  const cut = s.split(/(?<=[.!?])\s+/)[0] ?? s;
  return cut.length > 110 ? cut.slice(0, 107) + "…" : cut;
}

// Trim on a word boundary. The old helper cut mid-word and produced endings
// like "explain the chew vs." which read as a bug rather than a summary.
function clamp(s: string | undefined, max = 96): string {
  if (!s) return "";
  const t = s.trim();
  if (t.length <= max) return t;
  return t.slice(0, t.lastIndexOf(" ", max) > 0 ? t.lastIndexOf(" ", max) : max).replace(/[,;:—-]$/, "") + "…";
}

// Emoji stand-in for items with no photo. Only Instagram-sourced candidates
// carry an image_url, so website finds would otherwise be blank cards.
function artFor(c: Candidate): string {
  const t = `${c.name} ${c.storyline ?? ""}`.toLowerCase();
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
  // Never the cupcake — that's reserved for the Treat Radar wordmark.
  return "🍥";
}

// What the radar flagged it for — the card's colour band. Ordered by how much
// the signal actually matters, so each card shows its single strongest reason.
function bandFor(c: Candidate): { label: string; cls: string } {
  const w = c.weirdness ?? 1;
  if (w >= 3) return { label: "Weird find", cls: "bg-custard text-ink" };
  if (c.is_new) return { label: "New drop", cls: "bg-orchid text-white" };
  if ((c.consensus_count ?? 0) >= 2) return { label: `Seen ${c.consensus_count}×`, cls: "bg-berry text-white" };
  if (c.is_seasonal) return { label: "In season", cls: "bg-mint text-ink" };
  return { label: "Worth a look", cls: "bg-indigo-brand text-white" };
}

function CandidateCard({
  c,
  produced,
  lameness,
}: {
  c: Candidate;
  produced: boolean;
  lameness: number | null;
}) {
  const m = slotMeta(c.slot);
  const band = bandFor(c);
  const w = Math.min(3, Math.max(1, c.weirdness ?? 1));
  return (
    <div
      className={`relative flex h-full flex-col overflow-hidden rounded-xl border-2 border-ink bg-white shadow-[0_2px_0_rgba(42,27,61,.12)] ${
        produced ? "opacity-60" : ""
      }`}
    >
      <div className={`flex items-center justify-between px-2.5 py-1.5 text-[10px] uppercase tracking-wider ${band.cls}`}>
        <span className="truncate font-semibold">{band.label}</span>
        <span aria-label={`weirdness ${w} of 3`} className="shrink-0">{"★".repeat(w)}</span>
      </div>

      <CardArt src={c.image_url} emoji={artFor(c)} tint={`${m.hex}1a`} />

      {produced && (
        <span className="absolute right-[-6px] top-32 rotate-[9deg] rounded-sm bg-berry px-2 py-0.5 text-[9px] uppercase tracking-widest text-white shadow sm:top-36">
          Got it
        </span>
      )}

      <div className="flex flex-1 flex-col p-2.5">
        <p className="font-slab text-[13px] leading-tight text-ink">{c.name}</p>
        <p className="mt-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-ink-faint">
          <span className="truncate">{c.sources?.[0] ?? "unknown"}</span>
          <span className="shrink-0 rounded px-1 py-px" style={{ background: `${m.hex}1f`, color: m.hex }}>
            {m.label}
          </span>
        </p>
        {/* Blurb is the card voice Julie picked: flat, deadpan, 4-12 words.
            Falls back to the hook for digests generated before it existed. */}
        <p className="mt-1.5 flex-1 text-xs leading-snug text-ink-soft">
          {clamp(c.blurb || c.hook)}
        </p>
        <CandidateActions name={c.name} why={c.why} produced={produced} lameness={lameness} />
      </div>
    </div>
  );
}

export default async function Home() {
  const digest = await prisma.digest.findFirst({ orderBy: { runDate: "desc" } });
  const [enabledSources, candidatesToReview] = await Promise.all([
    prisma.source.findMany({ where: { enabled: true }, orderBy: { slug: "asc" } }),
    prisma.source.findMany({ where: { discovered: true, enabled: false }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);

  const candidates = ((digest?.candidates as unknown as Candidate[]) ?? []).filter(Boolean);

  // Which of this digest's candidates have already been filmed. Matched on the
  // normalized name because a candidate carries a display name, not an item id.
  const norm = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean).join(" ");
  const producedNames = new Set(
    (
      await prisma.item.findMany({
        where: { NOT: { producedAt: null } },
        select: { normalizedName: true },
      })
    ).map((i) => i.normalizedName),
  );
  const ratings = new Map(
    (
      await prisma.item.findMany({
        where: { NOT: { lameness: null } },
        select: { normalizedName: true, lameness: true },
      })
    ).map((i) => [i.normalizedName, i.lameness]),
  );
  const consensus = ((digest?.consensus as unknown as ConsensusCluster[]) ?? []).filter(Boolean);
  const stats = (digest?.stats as unknown as DigestStats) ?? null;

  const bySlot = (slot: Slot) => candidates.filter((c) => c.slot === slot);

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
      <header className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="font-slab text-2xl text-ink sm:text-3xl">🧁 Treat Radar</h1>
        <div className="flex items-center gap-3 text-xs uppercase tracking-widest text-ink-faint">
          <span>
            {digest
              ? `${candidates.length} to film · ${digest.runDate.toISOString().slice(0, 10)}`
              : "No digest yet — run the radar to populate."}
          </span>
          <Link
            href="/spin"
            className="rounded-full border-2 border-ink bg-custard px-3 py-1 font-semibold text-ink no-underline transition hover:brightness-95"
          >
            Pick for me
          </Link>
        </div>
      </header>

      {digest && (
        <>
          <section className="mb-5 rounded-2xl border-2 border-ink bg-white p-4 shadow-[0_2px_0_rgba(42,27,61,.12)] sm:p-5">
            <p className="font-slab text-[17px] leading-snug text-ink sm:text-xl">
              {digest.summary.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ")}
            </p>
            {stats && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Tag color="#16a34a">{stats.newCount} new</Tag>
                <Tag color="#f59e0b">{stats.seasonalCount} seasonal</Tag>
                <Tag color="#ef4444">{stats.consensusCount} consensus</Tag>
                <Tag>{stats.sourcesRun} sources scanned</Tag>
                {(stats.droppedCount ?? 0) > 0 && (
                  <Tag color="#78716c">{stats.droppedCount} ungrounded dropped</Tag>
                )}
              </div>
            )}
          </section>

          {consensus.length > 0 && (
            <section className="mb-6 rounded-2xl border-2 border-orchid/30 bg-orchid/[0.07] p-4">
              <h2 className="mb-2 font-slab text-sm text-orchid-dark">🔥 Everyone&apos;s pushing</h2>
              <div className="flex flex-wrap gap-2">
                {consensus.map((c, i) => (
                  <Tag key={i} color="#e11d48">
                    {c.theme} · {c.count}×
                  </Tag>
                ))}
              </div>
            </section>
          )}

          {/* One deck, not four sections. Each pillar only holds 2-3 candidates,
              so per-pillar grids left most of every row empty on desktop and
              read as broken. Cards carry their own pillar chip instead, and
              `items-start` stops an opened rationale from stretching its
              neighbours into tall empty boxes. */}
          <section>
            {/* Cards stretch to the tallest in their row (h-full, no items-start),
                so a row reads as one band. The rationale panel is capped and
                scrolls internally so opening it can't balloon the row. */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-5">
              {(Object.keys(SLOTS) as Slot[])
                .flatMap((slot) => bySlot(slot))
                .map((c, i) => (
                  <CandidateCard
                    key={i}
                    c={c}
                    produced={producedNames.has(norm(c.name))}
                    lameness={ratings.get(norm(c.name)) ?? null}
                  />
                ))}
            </div>
          </section>
        </>
      )}

      <section className="mt-10 grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="mb-2 flex items-baseline gap-2 text-sm font-semibold text-stone-700">
            Monitored sources ({enabledSources.length})
            <Link href="/sources" className="text-xs font-normal text-stone-400 underline hover:text-stone-700">
              edit
            </Link>
          </h2>
          <CollapsibleList limit={5} columns={2} noun="sources">
            {enabledSources.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm text-stone-600"
              >
                <span className="truncate">{s.name}</span>
                <span className="shrink-0 text-xs text-stone-400">{s.kind ?? s.type}</span>
              </div>
            ))}
          </CollapsibleList>
        </div>
        {candidatesToReview.length > 0 && (
          <div>
            <h2 className="mb-2 text-sm font-semibold text-stone-700">
              📍 Discovered nearby — review &amp; add IG handle ({candidatesToReview.length})
            </h2>
            <ul className="space-y-1 text-sm text-stone-600">
              {candidatesToReview.map((s) => (
                <li key={s.id} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5">
                  <span className="font-medium">{s.name}</span>
                  {s.area && <span className="text-xs text-stone-400"> — {s.area}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </main>
  );
}
