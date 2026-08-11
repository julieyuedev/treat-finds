import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { SLOTS, slotMeta, type Slot } from "@/lib/slots";
import type { Candidate, ConsensusCluster, DigestStats } from "@/lib/types";
import { CollapsibleList } from "./CollapsibleList";
import { CandidateActions } from "./CandidateActions";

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

function CandidateCard({ c, produced }: { c: Candidate; produced: boolean }) {
  const m = slotMeta(c.slot);
  return (
    <div
      className={`rounded-xl border border-stone-200 bg-white p-4 shadow-sm ${produced ? "opacity-60" : ""}`}
      style={{ borderLeft: `4px solid ${m.hex}` }}
    >
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-stone-900">{c.sources?.join(", ") || "Unknown spot"}</span>
        {c.is_new && <Tag color="#16a34a">new</Tag>}
        {c.is_seasonal && <Tag color="#f59e0b">seasonal</Tag>}
        {(c.consensus_count ?? 0) >= 2 && <Tag color="#ef4444">{c.consensus_count}×</Tag>}
      </div>
      <p className="text-xs text-stone-500">{c.name}</p>
      <p className="mt-1.5 text-sm font-medium text-stone-800">{firstSentence(c.storyline)}</p>
      <CandidateActions name={c.name} why={c.why} produced={produced} />
      {c.permalink && (
        <a className="mt-1 inline-block text-xs text-stone-400 underline hover:text-stone-600" href={c.permalink} target="_blank" rel="noreferrer">
          source ↗
        </a>
      )}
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
  const consensus = ((digest?.consensus as unknown as ConsensusCluster[]) ?? []).filter(Boolean);
  const stats = (digest?.stats as unknown as DigestStats) ?? null;

  const bySlot = (slot: Slot) => candidates.filter((c) => c.slot === slot);

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-stone-900">🧁 Treat Radar</h1>
        <p className="text-sm text-stone-500">
          {digest
            ? `Latest run: ${digest.runDate.toISOString().slice(0, 10)}`
            : "No digest yet — run the radar to populate."}
        </p>
      </header>

      {digest && (
        <>
          <section className="mb-6 rounded-xl border border-stone-200 bg-white p-4">
            <p className="text-stone-700">{digest.summary.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ")}</p>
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
            <section className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4">
              <h2 className="mb-2 text-sm font-semibold text-rose-700">🔥 Everyone&apos;s pushing</h2>
              <div className="flex flex-wrap gap-2">
                {consensus.map((c, i) => (
                  <Tag key={i} color="#e11d48">
                    {c.theme} · {c.count}×
                  </Tag>
                ))}
              </div>
            </section>
          )}

          <section className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {(Object.keys(SLOTS) as Slot[]).map((slot) => {
              const m = SLOTS[slot];
              const list = bySlot(slot);
              return (
                <div key={slot}>
                  <h2 className="mb-2 text-sm font-semibold" style={{ color: m.hex }}>
                    {m.emoji} {m.label}
                  </h2>
                  {list.length ? (
                    <CollapsibleList limit={2} noun="more">
                      {list.map((c, i) => (
                        <CandidateCard key={i} c={c} produced={producedNames.has(norm(c.name))} />
                      ))}
                    </CollapsibleList>
                  ) : (
                    <p className="text-xs text-stone-400">No candidates this cycle.</p>
                  )}
                </div>
              );
            })}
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
