import Link from "next/link";
import { prisma } from "@/lib/prisma";
import type { Candidate, ConsensusCluster, DigestStats } from "@/lib/types";
import { CollapsibleList } from "./CollapsibleList";
import { TicketItem, type TicketTag } from "./TicketItem";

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
  const [enabledSources, candidatesToReview] = await Promise.all([
    prisma.source.findMany({ where: { enabled: true }, orderBy: { slug: "asc" } }),
    prisma.source.findMany({ where: { discovered: true, enabled: false }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);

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

  const runDate = digest?.runDate.toISOString().slice(0, 10) ?? "";
  const orderNo = runDate.replaceAll("-", "");
  const prettyDate = digest
    ? digest.runDate.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
    : "";

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
      <header className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="font-slab text-2xl text-ink sm:text-3xl">🧁 Treat Radar</h1>
        <div className="flex items-center gap-3 text-xs uppercase tracking-widest text-ink-faint">
          <span>
            {digest ? `${candidates.length} finds · ${runDate}` : "No digest yet — run the radar to populate."}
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
        <section className="tkt-stage relative mx-auto mb-10 max-w-lg">
          {/* Puffy stickers, hand-placed over the ticket edges. */}
          <span className="tkt-sticker left-1.5 top-12" style={{ transform: "rotate(-10deg)" }} aria-hidden="true">
            🍰
          </span>
          <span className="tkt-sticker right-1 top-[58%]" style={{ transform: "rotate(11deg)" }} aria-hidden="true">
            🍓
          </span>
          <span
            className="tkt-sticker bottom-14 left-2 h-7 w-7 text-[13px]"
            style={{ transform: "rotate(-14deg)" }}
            aria-hidden="true"
          >
            ✨
          </span>

          <div className="tkt">
            <span className="tkt-stamp" aria-hidden="true">
              fresh finds · {prettyDate}
            </span>

            <div className="tkt-body">
              <div className="tkt-paper font-mono">
                <div className="relative border-b border-dashed border-tkt-line pb-3 text-center">
                  <span className="tkt-sparkle left-4 top-1" aria-hidden="true">✦</span>
                  <span className="tkt-sparkle right-6 top-4 text-[8px]" aria-hidden="true">✦</span>
                  <span className="tkt-sparkle left-10 top-7 text-[7px]" aria-hidden="true">✧</span>
                  <div className="tkt-outline font-slab text-[22px] tracking-[0.08em]">TREAT RADAR</div>
                  <div className="mt-1 text-[9.5px] uppercase tracking-[0.18em] text-tkt-faint">
                    Cedar Park · {prettyDate} · order #{orderNo}
                  </div>
                </div>

                <p className="border-b border-dotted border-tkt-line/60 py-2.5 text-[11px] leading-relaxed text-tkt-deep/80">
                  {digest.summary.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ")}
                </p>

                {candidates.map((c, i) => {
                  const t = tagFor(c);
                  return (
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
                    />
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
                    {typeof stats.costUsd === "number" && (
                      <div className="mt-1 flex justify-between border-t border-dotted border-tkt-line/60 pt-1 font-bold text-berry">
                        <span>Total (api)</span>
                        <span>${stats.costUsd.toFixed(2)}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-3 border-t border-dashed border-tkt-line pt-2.5 text-center">
                  <p className="text-[9px] uppercase tracking-[0.18em] text-tkt-faint">
                    see you in the next treat 🤍
                  </p>
                  <p className="mt-0.5 text-[8.5px] text-tkt-faint/80">(tap a treat to cross it off)</p>
                </div>
              </div>

              {/* Admit-one stub: dashed tear line, bottom-up label, its own barcode. */}
              <div className="tkt-stub font-mono">
                <span className="tkt-vertical text-[9px] uppercase text-tkt-deep">fresh finds ✦</span>
                <span className="tkt-outline font-slab text-xl">{candidates.length}</span>
                <span className="tkt-barcode-v" aria-hidden="true" />
              </div>
            </div>
          </div>
        </section>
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
