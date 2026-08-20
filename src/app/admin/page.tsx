import Link from "next/link";
import { auth, signIn, signOut } from "@/auth";
import { prisma } from "@/lib/prisma";
import { SourceToggles } from "../sources/SourceToggles";
import { AdminControls } from "./AdminControls";
import { DismissList, type DismissRow } from "./DismissList";

export const dynamic = "force-dynamic";

// Backstage. Everything that used to clutter the public ticket page lives
// here: run controls, the schedule switch, and the monitored-source toggles.
export default async function AdminPage() {
  const session = await auth();
  if (!session) {
    return (
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="tkt-outline tkt-hilite tkt-hilite--part mx-auto w-fit font-slab text-[26px] tracking-[0.06em]">BACKSTAGE</h1>
        <p className="mt-3 font-mono text-[11px] uppercase tracking-widest text-tkt-deep/60">
          staff entrance · sign in to continue
        </p>
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/admin" });
          }}
        >
          <button className="mt-6 rounded-full border-2 border-tkt-deep bg-berry px-6 py-2 font-slab text-white shadow-[0_2px_0_rgba(179,74,102,.6)] transition active:translate-y-0.5 active:shadow-none">
            Sign in with Google
          </button>
        </form>
        <p className="mt-6">
          <Link href="/" className="font-mono text-[10px] uppercase tracking-widest text-tkt-faint underline decoration-dotted hover:text-tkt-deep">
            back to the ticket
          </Link>
        </p>
      </main>
    );
  }

  const [sources, discovered, latest, recentItems, voteRows] = await Promise.all([
    prisma.source.findMany({
      where: { discovered: false },
      select: { slug: true, name: true, ref: true, kind: true, area: true, enabled: true, cooldownExempt: true },
      orderBy: [{ kind: "asc" }, { name: "asc" }],
    }),
    prisma.source.findMany({
      where: { discovered: true, enabled: false },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.digest.findFirst({ orderBy: { runDate: "desc" } }),
    // Everything the engine has proposed lately, so Julie can retire the
    // ones that were bad or unavailable. Produced items are already
    // retired and do not need a tick.
    prisma.item.findMany({
      where: { producedAt: null, lastSeenAt: { gte: new Date(Date.now() - 45 * 864e5) } },
      select: { name: true, dismissedAt: true, source: { select: { name: true } } },
      orderBy: [{ dismissedAt: "asc" }, { lastSeenAt: "desc" }],
      take: 60,
    }),
    // Raw: VisitorVote lives outside the Prisma schema, like Setting.
    prisma
      .$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*) AS n FROM "VisitorVote"`)
      .catch(() => [{ n: BigInt(0) }]),
  ]);

  const stats = (latest?.stats ?? null) as { sourcesRun?: number; newCount?: number; costUsd?: number } | null;
  const candidates = ((latest?.candidates ?? []) as { name?: string; weirdness?: number }[]).filter((c) => c?.name);
  const lastRunDate = latest?.runDate.toISOString().slice(0, 10) ?? null;
  const visitorVotes = Number(voteRows[0]?.n ?? 0);

  return (
    <main className="mx-auto max-w-2xl px-4 py-7 sm:px-6">
      <header className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="tkt-outline tkt-hilite tkt-hilite--part w-fit font-slab text-[26px] tracking-[0.06em]">BACKSTAGE</h1>
        <span className="flex items-baseline gap-3">
          <Link
            href="/"
            className="font-mono text-[11px] uppercase tracking-widest text-tkt-deep/60 underline decoration-dotted hover:text-tkt-deep"
          >
            back to the ticket
          </Link>
          <form
            className="contents"
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/" });
            }}
          >
            <button className="font-mono text-[11px] uppercase tracking-widest text-tkt-faint underline decoration-dotted hover:text-tkt-deep">
              sign out
            </button>
          </form>
        </span>
      </header>

      <AdminControls />

      {latest && (
        <section className="mt-4 rounded-2xl border-2 border-tkt-line bg-tkt-paper p-4 font-mono text-[11px] uppercase tracking-widest">
          <h2 className="mb-2 text-[11px] tracking-[0.18em] text-tkt-deep">last run · {lastRunDate}</h2>
          <div className="flex justify-between text-tkt-faint">
            <span>Sources scanned</span>
            <span>{stats?.sourcesRun ?? "-"}</span>
          </div>
          <div className="flex justify-between text-tkt-faint">
            <span>New this run</span>
            <span>{stats?.newCount ?? "-"}</span>
          </div>
          <div className="flex justify-between text-tkt-faint">
            <span>Visitor votes (all time)</span>
            <span>{visitorVotes}</span>
          </div>
          {typeof stats?.costUsd === "number" && (
            <div className="mt-1 flex justify-between border-t border-dotted border-tkt-line/60 pt-1 font-bold text-berry">
              <span>Total (api)</span>
              <span>${stats.costUsd.toFixed(2)}</span>
            </div>
          )}
          {candidates.length > 0 && (
            <div className="mt-2 border-t border-dotted border-tkt-line/60 pt-2 normal-case tracking-normal">
              <div className="mb-1 font-mono text-[9px] uppercase tracking-[0.18em] text-tkt-faint">weird-o-meter</div>
              {candidates.map((c, i) => (
                <div key={i} className="flex justify-between text-[10.5px] text-tkt-deep/75">
                  <span className="truncate pr-2">{c.name}</span>
                  <span className="shrink-0 text-berry">
                    {"★".repeat(Math.min(3, Math.max(1, c.weirdness ?? 1)))}
                    <span className="text-tkt-line">{"★".repeat(Math.max(0, 3 - (c.weirdness ?? 1)))}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-tkt-deep">
          monitored sources ({sources.filter((s) => s.enabled).length}/{sources.length})
        </h2>
        <SourceToggles sources={sources} />
      </section>

      <section className="mt-8">
        <h2 className="mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-tkt-deep">
          don&apos;t regenerate ({recentItems.filter((i) => i.dismissedAt).length}/{recentItems.length})
        </h2>
        <p className="mb-2 font-mono text-[10px] leading-snug text-tkt-faint">
          tick a treat to retire it for good · anything left unticked stays in the pool
        </p>
        <DismissList
          rows={recentItems.map<DismissRow>((i) => ({
            name: i.name,
            source: i.source.name,
            dismissed: i.dismissedAt !== null,
          }))}
        />
      </section>

      {discovered.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-tkt-deep">
            📍 discovered nearby: needs an IG handle ({discovered.length})
          </h2>
          <ul className="space-y-1">
            {discovered.map((s) => (
              <li key={s.id} className="rounded-lg border-2 border-tkt-line/70 bg-tkt-paper px-3 py-1.5">
                <span className="font-slab text-[13px] text-tkt-deep">{s.name}</span>
                {s.area && <span className="font-mono text-[10px] text-tkt-faint"> · {s.area}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
