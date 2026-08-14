import Link from "next/link";
import { prisma } from "@/lib/prisma";
import type { Candidate, ConsensusCluster, DigestStats } from "@/lib/types";
import { TicketItem, type TicketTag } from "./TicketItem";
import { DismissableStamp } from "./DismissableStamp";
import { TicketFlip } from "./TicketFlip";
import { ScratchCover } from "./ScratchCover";
import { SignLine } from "./SignLine";

export const dynamic = "force-dynamic";

// Trim on a word boundary so a long fallback hook never cuts mid-word.
function clamp(s: string | undefined, max = 96): string {
  if (!s) return "";
  const t = s.trim();
  if (t.length <= max) return t;
  return t.slice(0, t.lastIndexOf(" ", max) > 0 ? t.lastIndexOf(" ", max) : max).replace(/[,;:—-]$/, "") + "…";
}

// The single strongest reason the radar pulled this item, as a receipt tag.
function tagFor(c: Candidate): { tag: TicketTag; label: string } {
  const w = c.weirdness ?? 1;
  if (w >= 3) return { tag: "weird", label: "weird!" };
  if (c.is_new) return { tag: "new", label: "new" };
  if ((c.consensus_count ?? 0) >= 2) return { tag: "consensus", label: `${c.consensus_count}×` };
  if (c.is_seasonal) return { tag: "season", label: "season" };
  return { tag: "look", label: "look" };
}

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

  // The secret treat hides under gold foil: the weirdest candidate (latest one
  // on ties), unless Julie already crossed it off in the DB.
  let secretIdx = -1;
  if (candidates.length > 1) {
    let best = 0;
    candidates.forEach((c, i) => {
      const w = c.weirdness ?? 1;
      if (w >= best && !producedNames.has(norm(c.name))) {
        best = w;
        secretIdx = i;
      }
    });
  }

  const runDate = digest?.runDate.toISOString().slice(0, 10) ?? "";
  const orderNo = runDate.replaceAll("-", "");
  const prettyDate = digest
    ? digest.runDate.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
    : "";

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
      <header className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="tkt-outline font-slab text-3xl tracking-[0.06em] sm:text-4xl">TREAT RADAR</h1>
        <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-widest text-tkt-deep/60">
          <span>
            {digest ? `${candidates.length} finds · ${runDate}` : "No digest yet — run the radar to populate."}
          </span>
          <Link
            href="/spin"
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
              count={candidates.length}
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
                    <p className="mt-2">circle what looks good. cross out what&apos;s been served.</p>
                    <p className="mt-4">— the robot</p>
                  </div>
                  <div className="text-center">
                    <span className="inline-block -rotate-6 rounded-md border-2 border-dashed border-tkt-line px-2 py-1 text-[8.5px] uppercase tracking-[0.2em] text-tkt-faint">
                      no refunds · treats only ✦
                    </span>
                    <p className="mt-2 text-[8.5px] uppercase tracking-[0.18em] text-tkt-faint/80">tap to flip back</p>
                  </div>
                </div>
              }
            >
              <div className="tkt-paper font-mono">
                <div className="relative border-b border-dashed border-tkt-line pb-3 text-center">
                  <span className="tkt-sparkle left-4 top-1" aria-hidden="true">✦</span>
                  <span className="tkt-sparkle right-6 top-4 text-[8px]" aria-hidden="true">✦</span>
                  <span className="tkt-sparkle left-10 top-7 text-[7px]" aria-hidden="true">✧</span>
                  <div className="tkt-outline font-slab text-[22px] tracking-[0.08em]">TREAT RADAR</div>
                  <div className="mt-1 text-[10px] tracking-[0.14em] text-tkt-deep/80">order for: jellie</div>
                  <div className="mt-0.5 text-[9.5px] uppercase tracking-[0.18em] text-tkt-faint">
                    Austin, Texas · {prettyDate} · order #{orderNo}
                  </div>
                </div>

                {candidates.map((c, i) => {
                  const t = tagFor(c);
                  const item = (
                    <TicketItem
                      key={i}
                      name={c.name}
                      line={clamp(c.blurb || c.hook)}
                      source={c.sources?.[0] ?? "unknown"}
                      tag={t.tag}
                      tagLabel={t.label}
                      stars={Math.min(3, Math.max(1, c.weirdness ?? 1))}
                      imageUrl={c.image_url || undefined}
                      why={c.why}
                      permalink={c.permalink || undefined}
                      produced={producedNames.has(norm(c.name))}
                      lameness={ratings.get(norm(c.name)) ?? null}
                      eatCount={eatCounts.get(norm(c.name)) ?? 0}
                    />
                  );
                  if (i !== secretIdx) return item;
                  return (
                    <div key={i} className="relative">
                      {item}
                      <ScratchCover storageKey={`tkt-scratch-${orderNo}`} />
                    </div>
                  );
                })}

                {consensus.length > 0 && (
                  <div className="pt-2.5">
                    <div className="mb-1 text-[9px] uppercase tracking-[0.2em] text-berry">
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

                {stats && (
                  <div className="mt-2.5 border-t border-dashed border-tkt-line pt-2.5 text-[10px] uppercase tracking-widest">
                    <div className="flex justify-between text-tkt-deep">
                      <span>Treats pulled</span>
                      <span>{candidates.length}</span>
                    </div>
                    <div className="flex justify-between text-tkt-faint">
                      <span>Sources scanned</span>
                      <span>{stats.sourcesRun}</span>
                    </div>
                    <div className="flex justify-between text-tkt-faint">
                      <span>New this run</span>
                      <span>{stats.newCount}</span>
                    </div>
                  </div>
                )}

                <SignLine />

                <div className="mt-3 border-t border-dashed border-tkt-line pt-2.5 text-center">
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
