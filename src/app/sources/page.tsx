import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { SourceToggles } from "./SourceToggles";

export const dynamic = "force-dynamic";

export default async function SourcesPage() {
  const sources = await prisma.source.findMany({
    where: { discovered: false },
    select: {
      slug: true,
      name: true,
      ref: true,
      kind: true,
      area: true,
      enabled: true,
      cooldownExempt: true,
    },
    orderBy: [{ kind: "asc" }, { name: "asc" }],
  });

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6">
        <Link href="/" className="text-xs text-stone-500 underline hover:text-stone-800">
          ← digest
        </Link>
        <h1 className="mt-2 text-xl font-bold text-stone-900">Sources</h1>
        <p className="mt-1 text-sm text-stone-600">
          Turn a source on or off. Takes effect on the next run, no deploy needed.
        </p>
      </div>
      <SourceToggles sources={sources} />
    </main>
  );
}
