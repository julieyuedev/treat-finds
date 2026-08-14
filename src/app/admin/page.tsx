import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { SourceToggles } from "../sources/SourceToggles";
import { AdminControls } from "./AdminControls";

export const dynamic = "force-dynamic";

// Backstage. Everything that used to clutter the public ticket page lives
// here: run controls, the schedule switch, and the monitored-source toggles.
export default async function AdminPage() {
  const [sources, discovered] = await Promise.all([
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
  ]);

  return (
    <main className="mx-auto max-w-2xl px-4 py-7 sm:px-6">
      <header className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="tkt-outline font-slab text-3xl tracking-[0.06em]">BACKSTAGE</h1>
        <Link
          href="/"
          className="font-mono text-[11px] uppercase tracking-widest text-tkt-deep/60 underline decoration-dotted hover:text-tkt-deep"
        >
          back to the ticket
        </Link>
      </header>

      <AdminControls />

      <section className="mt-8">
        <h2 className="mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-tkt-deep">
          monitored sources ({sources.filter((s) => s.enabled).length}/{sources.length})
        </h2>
        <SourceToggles sources={sources} />
      </section>

      {discovered.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-tkt-deep">
            📍 discovered nearby — needs an IG handle ({discovered.length})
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
