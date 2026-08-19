import Link from "next/link";
import { prisma } from "@/lib/prisma";
import type { Candidate, ConsensusCluster, DigestStats } from "@/lib/types";
import { TicketItem, type TicketTag } from "./TicketItem";
import { DismissableStamp } from "./DismissableStamp";
import { TicketFlip } from "./TicketFlip";
import { SignLine } from "./SignLine";

export const dynamic = "force-dynamic";

// Trim on a word boundary so a long fallback hook never cuts mid-word.
function clamp(s: string | undefined, max = 96): string {
  if (!s) return "";
  const t = s.trim();
  if (t.length <= max) return t;
  return t.slice(0, t.lastIndexOf(" ", max) > 0 ? t.lastIndexOf(" ", max) : max).replace(/[,;:—-]$/, "") + "…";
}

// Factual release tags only; whether a treat is weird is the viewer's call.
// No "new" tag: it described how new the item was to the radar's database,
// not the treat itself, and true release recency isn't reliably knowable.
function tagFor(c: Candidate): { tag: TicketTag; label: string } | null {
  if (c.is_limited) return { tag: "limited", label: "limited" };
  if (c.is_seasonal) return { tag: "season", label: "seasonal" };
  if ((c.consensus_count ?? 0) >= 2) return { tag: "consensus", label: `${c.consensus_count}×` };
  return null;
}

// Phil's rotating remark on the ticket back, one per order. Written by
// Julie; Phil speaks in third person and accepts no liability.
const PHIL_QUOTES = [
  "circle one. phil has places to be.",
  "choose with confidence. or don't. phil will know.",
  "the mango one made a strong case.",
  "this list was prepared under mild dessert supervision.",
  "phil recommends acting before common sense returns.",
  "a flan reviewed these options. show some respect.",
  "no pressure, but the snack clock is ticking.",
  "read fast. cravings are perishable.",
  "the list is objective. phil is not.",
  "some treats are chosen. some treats choose violence.",
  "phil saw the limited tag and became difficult.",
  "one of these is correct. emotionally, at least.",
  "the robot gathered the facts. phil brought judgment.",
  "please do not question the dessert process.",
  "printed fresh, judged immediately.",
  "phil cannot legally call this destiny.",
  "circle something before the vibe expires.",
  "the kitchen is closed, but the opinions remain.",
  "phil has reviewed the evidence and wants a snack.",
  "if this changes your life, phil accepts no liability.",
];

export default async function Home() {
  const digest = await prisma.digest.findFirst({ orderBy: { runDate: "desc" } });

  const candidates = ((digest?.candidates as unknown as Candidate[]) ?? []).filter(Boolean);

  // Which candidates Julie has already filmed, and how she rated past
  // suggestions. Matched on normalized name — candidates carry display names.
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

  // "I'd eat this" tallies from visitors, keyed by normalized name.
  const eatRows = await prisma
    .$queryRawUnsafe<{ n: string; c: bigint }[]>(
      `SELECT "normalizedName" AS n, count(*) AS c FROM "VisitorVote" WHERE kind = 'eat' GROUP BY 1`,
    )
    .catch(() => [] as { n: string; c: bigint }[]);
  const eatCounts = new Map(eatRows.map((r) => [r.n, Number(r.c)]));

  // Guest signatures are fetched server-side so the ticket's height never
  // changes after first paint (the old client fetch nudged the paper).
  const sigRows = await prisma
    .$queryRawUnsafe<{ initials: string }[]>(
      `SELECT initials FROM "Signature" WHERE "createdAt" >= date_trunc('week', now()) ORDER BY id ASC LIMIT 60`,
    )
    .catch(() => [] as { initials: string }[]);
  const signatures = sigRows.map((r) => r.initials);

  // The stub number counts order tickets, not treats. Julie reset it to 1 on
  // 2026-08-15's digest (nothing filmed before then), so only tickets from
  // that date forward count.
  const orderCount = await prisma.digest.count({ where: { runDate: { gte: new Date("2026-08-15") } } });

  const runDate = digest?.runDate.toISOString().slice(0, 10) ?? "";
  const orderNo = runDate.replaceAll("-", "");
  const philQuote = PHIL_QUOTES[(parseInt(orderNo || "0", 10) || 0) % PHIL_QUOTES.length];
  const prettyDate = digest
    ? digest.runDate.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
    : "";

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
      <header className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="tkt-outline tkt-hilite tkt-hilite--part w-fit font-slab text-[26px] tracking-[0.06em] sm:text-3xl">TREATS RADAR</h1>
        <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-widest text-tkt-deep/60">
          <span>
            {digest ? `${candidates.length} finds · ${runDate}` : "No digest yet — run the radar to populate."}
          </span>
          <Link
            href="/treats-printer"
            className="rounded-full border-2 border-tkt-deep bg-berry px-3 py-1 font-semibold text-white no-underline shadow-[0_2px_0_rgba(179,74,102,.6)] transition hover:brightness-105 active:translate-y-0.5 active:shadow-none"
          >
            Pick for me
          </Link>
        </div>
      </header>

      {digest && (
        <section className="tkt-stage relative mx-auto max-w-lg">
          <div className="tkt">
            <DismissableStamp label={`order up! · ${prettyDate}`} storageKey={`tkt-stamp-${orderNo}`} />

            <TicketFlip
              count={orderCount}
              back={
                <div className="tkt-paper flex flex-col justify-between font-mono">
                  <div className="border-b border-dashed border-tkt-line pb-2 text-center text-[9.5px] uppercase tracking-[0.18em] text-tkt-faint">
                    receipt back · order #{orderNo}
                  </div>
                  <div className="tkt-hand -rotate-1 py-4 text-[14px] leading-relaxed text-tkt-deep">
                    <p>went through {stats?.sourcesRun ?? "a pile of"} accounts for this order.</p>
                    <p className="mt-2">
                      {stats?.newCount ?? "some"} new treats since last time. wrote down {candidates.length}.
                    </p>
                    <p className="mt-2">{philQuote}</p>
                    <p className="mt-4">- phil</p>
                  </div>
                  {/* Own flex child, so justify-between floats the tag up
                      and away from the flip hint pinned at the bottom. */}
                  <div className="text-center">
                    <span className="inline-block -rotate-6 rounded-md border-2 border-dashed border-tkt-line px-2 py-1 text-[8.5px] uppercase tracking-[0.2em] text-tkt-faint">
                      no refunds · treats only ✦
                    </span>
                  </div>
                  <p className="text-center text-[8.5px] uppercase tracking-[0.18em] text-tkt-faint/80">tap to flip back</p>
                </div>
              }
            >
              <div className="tkt-paper font-mono">
                <div className="relative border-b border-dashed border-tkt-line pb-3 text-center">
                  <span className="tkt-sparkle left-4 top-1" aria-hidden="true">✦</span>
                  <span className="tkt-sparkle right-6 top-4 text-[8px]" aria-hidden="true">✦</span>
                  <span className="tkt-sparkle left-10 top-7 text-[7px]" aria-hidden="true">✧</span>
                  <div className="text-center"><span className="tkt-outline tkt-hilite tkt-hilite--part font-slab text-[22px] tracking-[0.08em]">TREATS RADAR</span></div>
                  <div className="mt-1 text-[10px] tracking-[0.14em] text-tkt-deep/80">Order for: Jellie</div>
                  <div className="mt-0.5 text-[9.5px] uppercase tracking-[0.18em] text-tkt-faint">
                    Austin, Texas · {prettyDate} · order #{orderNo}
                  </div>
                </div>

                {(() => {
                  // The wildcard leads. Lanes are Austin geography and mean
                  // nothing to a viewer in another state, but a pop-up or a
                  // night market reads anywhere, so the one find a stranger
                  // can understand sits at the top of the ticket under its
                  // own rule rather than buried in the list.
                  const renderItem = (c: (typeof candidates)[number], i: number) => {
                    const t = tagFor(c);
                    return (
                      <TicketItem
                        key={i}
                        name={c.name}
                        line={clamp(c.blurb || c.hook)}
                        source={(c.sources?.[0] ?? "unknown").replace(/\s*\(ig\)\s*$/i, "")}
                        tag={t?.tag}
                        tagLabel={t?.label}
                        why={c.why}
                        quote={c.quote}
                        lane={c.lane}
                        permalink={c.permalink || undefined}
                        produced={producedNames.has(norm(c.name))}
                        lameness={ratings.get(norm(c.name)) ?? null}
                        eatCount={eatCounts.get(norm(c.name)) ?? 0}
                      />
                    );
                  };
                  const wild = candidates.filter((c) => c.lane === "wildcard");
                  const rest = candidates.filter((c) => c.lane !== "wildcard");
                  return (
                    <>
                      {wild.length > 0 && (
                        <div className="tkt-wild">
                          <span className="tkt-wild-label">wildcard</span>
                          {wild.map((c, i) => renderItem(c, i))}
                        </div>
                      )}
                      {rest.map((c, i) => renderItem(c, wild.length + i))}
                    </>
                  );
                })()}

                {/* Receipt order: line items, then their total, then the
                    fine print. The estimate is an honest guess ($4-9 per
                    treat) until the runner extracts real prices. */}
                <div className="mt-2.5 text-[10px] uppercase tracking-widest">
                  <div className="tkt-hilite flex justify-between font-bold text-[#a53860]">
                    <span>Total ({candidates.length} treats)</span>
                    <span>est. ${candidates.length * 4}-{candidates.length * 9}</span>
                  </div>
                  {stats && (
                    <div className="mt-1 text-[9px] normal-case tracking-[0.14em] text-tkt-faint">
                      pulled from {stats.sourcesRun} sources
                    </div>
                  )}
                </div>

                {consensus.length > 0 && (
                  <div className="mt-4 border-t border-dashed border-tkt-line pt-3">
                    <div className="mb-1 text-[9px] uppercase tracking-[0.2em] text-[#a53860]">
                      Everyone&apos;s ordering
                    </div>
                    {consensus.map((c, i) => (
                      <div key={i} className="flex justify-between text-[10.5px] text-tkt-deep/75">
                        <span className="truncate pr-2">{c.theme}</span>
                        <span className="shrink-0">{c.count}×</span>
                      </div>
                    ))}
                  </div>
                )}

                <SignLine initial={signatures} />

                <div className="mt-3 pt-1 text-center">
                  <p className="text-[9px] uppercase tracking-[0.18em] text-tkt-faint">
                    see you in the next treat
                  </p>
                </div>
              </div>
            </TicketFlip>
          </div>
        </section>
      )}

      <p className="mt-4 text-center">
        <Link href="/admin" className="font-mono text-[9px] uppercase tracking-[0.2em] text-tkt-faint/80 no-underline hover:text-tkt-deep">
          ✦ admin
        </Link>
      </p>
    </main>
  );
}
