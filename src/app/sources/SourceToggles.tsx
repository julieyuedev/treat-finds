"use client";

import { useState } from "react";

import { COOLDOWN_DAYS } from "@/lib/cooldown";

export type SourceRow = {
  slug: string;
  name: string;
  ref: string;
  kind: string | null;
  area: string | null;
  enabled: boolean;
  cooldownExempt: boolean;
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "sep 22", which is all the precision a month-long bench needs.
 *
 * Formatted from UTC parts rather than toLocaleDateString. This component is
 * server-rendered as well as hydrated, so a local-timezone format made Vercel
 * (UTC) and a browser at UTC-5 disagree about the day for anything filmed
 * between midnight and 5am UTC, which is most evening filming, and React
 * flagged it as a hydration mismatch.
 */
function shortDate(d: string | Date): string {
  const date = new Date(d);
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

const KIND_LABEL: Record<string, string> = {
  grocery: "Grocery & big-box",
  aggregator: "Viral-finds accounts",
  national_chain: "National chains",
  local: "Local independents",
};

// Auth rides on the Google session cookie - this page only renders when
// signed in, so there's no secret to manage client-side anymore.
/** Source name -> ISO date it comes off cooldown. Serialized, so dates arrive
 *  as strings across the server component boundary. */
export type BenchedMap = Record<string, string | Date>;

export function SourceToggles({
  sources,
  benched = {},
}: {
  sources: SourceRow[];
  benched?: BenchedMap;
}) {
  const [rows, setRows] = useState(sources);
  // Local copy so exempting a source clears its badge immediately. The prop is
  // a server snapshot; without this the badge sat there after a successful
  // toggle and there was no way to tell the exemption had taken.
  const [benchedRows, setBenchedRows] = useState(benched);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Collapsed per kind - 43 sources in one column buried the toggles.
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  async function toggle(slug: string, field: "enabled" | "cooldownExempt", next: boolean) {
    setBusy(slug);
    setError(null);
    // Optimistic: flip immediately, roll back if the server disagrees.
    setRows((r) => r.map((s) => (s.slug === slug ? { ...s, [field]: next } : s)));
    // Exempting a source takes it off the bench right away, so drop the badge
    // with the same optimism. Captured for the rollback below.
    const name = rows.find((s) => s.slug === slug)?.name;
    const wasBenched = name ? benchedRows[name] : undefined;
    if (field === "cooldownExempt" && next && name) {
      setBenchedRows((b) => {
        const { [name]: _dropped, ...rest } = b;
        return rest;
      });
    }
    try {
      const res = await fetch("/api/sources/toggle", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, [field]: next }),
      });
      if (!res.ok) {
        setRows((r) => r.map((s) => (s.slug === slug ? { ...s, [field]: !next } : s)));
        if (name && wasBenched) setBenchedRows((b) => ({ ...b, [name]: wasBenched }));
        const msg = await res.json().catch(() => ({}));
        setError(res.status === 401 ? "Session expired. Sign in again." : msg.error || `Failed (${res.status})`);
      }
    } catch {
      setRows((r) => r.map((s) => (s.slug === slug ? { ...s, [field]: !next } : s)));
      if (name && wasBenched) setBenchedRows((b) => ({ ...b, [name]: wasBenched }));
      setError("Network error.");
    } finally {
      setBusy(null);
    }
  }

  const groups = Object.entries(
    rows.reduce<Record<string, SourceRow[]>>((acc, s) => {
      (acc[s.kind ?? "other"] ??= []).push(s);
      return acc;
    }, {}),
  ).sort(([a], [b]) => a.localeCompare(b));

  const onCount = rows.filter((s) => s.enabled).length;

  return (
    <div>
      <p className="mb-3 font-mono text-[11px] text-tkt-deep/70">
        {onCount} of {rows.length} sources enabled · the runner fetches every enabled source, so
        turning things off shortens the run and lowers cost
      </p>
      {error && <p className="mb-3 font-mono text-[11px] text-berry">{error}</p>}

      {groups.map(([kind, list]) => {
        const isOpen = expanded[kind] ?? false;
        const shown = isOpen ? list : list.slice(0, 5);
        const hidden = list.length - shown.length;
        return (
        <section key={kind} className="mb-6">
          <h2 className="mb-2 font-slab text-sm text-tkt-deep">
            {KIND_LABEL[kind] ?? kind}{" "}
            <span className="font-mono text-[10px] text-tkt-faint">
              ({list.filter((s) => s.enabled).length}/{list.length})
            </span>
          </h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {shown.map((s) => (
              <div
                key={s.slug}
                className="flex items-center justify-between gap-3 rounded-lg border-2 border-tkt-line/70 bg-tkt-paper px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-slab text-[13px] text-tkt-deep">{s.name}</p>
                  <p className="truncate font-mono text-[10px] text-tkt-faint">
                    @{s.ref}
                    {s.area ? ` · ${s.area}` : ""}
                    {/* Status, not a setting: this venue was filmed recently and
                        the ranker is currently skipping it. The toggle to the
                        right is the policy; this is what the policy is doing. */}
                    {benchedRows[s.name] && (
                      <span className="text-berry"> · benched until {shortDate(benchedRows[s.name])}</span>
                    )}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => toggle(s.slug, "cooldownExempt", !s.cooldownExempt)}
                    disabled={busy === s.slug}
                    aria-pressed={s.cooldownExempt}
                    title={
                      s.cooldownExempt
                        ? "Cooldown off: can be featured again right away"
                        : `Cooldown on: benched for ${COOLDOWN_DAYS} days after you film here`
                    }
                    // Both states carry a border. Without one the off state read
                    // as a disabled label sitting next to the real toggle, so the
                    // control was invisible and nothing was ever exempted.
                    className={`shrink-0 rounded-full border px-2 py-1 font-mono text-[9px] uppercase tracking-wide transition disabled:opacity-40 ${
                      s.cooldownExempt
                        ? "border-custard bg-custard/40 text-tkt-deep"
                        : "border-tkt-line bg-white text-tkt-faint hover:border-tkt-deep/40 hover:text-tkt-deep"
                    }`}
                  >
                    cooldown {s.cooldownExempt ? "off" : "on"}
                  </button>
                  <button
                    onClick={() => toggle(s.slug, "enabled", !s.enabled)}
                    disabled={busy === s.slug}
                    aria-pressed={s.enabled}
                    className={`rounded-full px-3 py-1 font-mono text-[10px] uppercase tracking-wide transition disabled:opacity-40 ${
                      s.enabled ? "bg-mint/25 text-tkt-deep" : "bg-white text-tkt-faint"
                    }`}
                  >
                    {busy === s.slug ? "…" : s.enabled ? "on" : "off"}
                  </button>
                </div>
              </div>
            ))}
          </div>
          {hidden > 0 && (
            <button
              onClick={() => setExpanded((e) => ({ ...e, [kind]: true }))}
              className="mt-2 w-full rounded-lg border-2 border-tkt-line/70 bg-white px-3 py-1.5 font-mono text-[10px] uppercase tracking-wide text-tkt-deep transition hover:bg-tkt-paper"
            >
              Show {hidden} more ↓
            </button>
          )}
          {isOpen && list.length > 5 && (
            <button
              onClick={() => setExpanded((e) => ({ ...e, [kind]: false }))}
              className="mt-2 w-full rounded-lg border-2 border-tkt-line/70 bg-white px-3 py-1.5 font-mono text-[10px] uppercase tracking-wide text-tkt-deep transition hover:bg-tkt-paper"
            >
              Show less
            </button>
          )}
        </section>
        );
      })}
    </div>
  );
}
