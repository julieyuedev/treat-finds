"use client";

import { useState } from "react";

export type SourceRow = {
  slug: string;
  name: string;
  ref: string;
  kind: string | null;
  area: string | null;
  enabled: boolean;
  cooldownExempt: boolean;
};

const KIND_LABEL: Record<string, string> = {
  grocery: "Grocery & big-box",
  aggregator: "Viral-finds accounts",
  national_chain: "National chains",
  local: "Local independents",
};

// Auth rides on the Google session cookie — this page only renders when
// signed in, so there's no secret to manage client-side anymore.
export function SourceToggles({ sources }: { sources: SourceRow[] }) {
  const [rows, setRows] = useState(sources);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Collapsed per kind — 43 sources in one column buried the toggles.
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  async function toggle(slug: string, field: "enabled" | "cooldownExempt", next: boolean) {
    setBusy(slug);
    setError(null);
    // Optimistic: flip immediately, roll back if the server disagrees.
    setRows((r) => r.map((s) => (s.slug === slug ? { ...s, [field]: next } : s)));
    try {
      const res = await fetch("/api/sources/toggle", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, [field]: next }),
      });
      if (!res.ok) {
        setRows((r) => r.map((s) => (s.slug === slug ? { ...s, [field]: !next } : s)));
        const msg = await res.json().catch(() => ({}));
        setError(res.status === 401 ? "Session expired — sign in again." : msg.error || `Failed (${res.status})`);
      }
    } catch {
      setRows((r) => r.map((s) => (s.slug === slug ? { ...s, [field]: !next } : s)));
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
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => toggle(s.slug, "cooldownExempt", !s.cooldownExempt)}
                    disabled={busy === s.slug}
                    aria-pressed={s.cooldownExempt}
                    title={
                      s.cooldownExempt
                        ? "Exempt from the 30-day cooldown — can be featured again right away"
                        : "Benched for 30 days after you film here"
                    }
                    className={`rounded-full px-2 py-1 font-mono text-[9px] uppercase tracking-wide transition disabled:opacity-40 ${
                      s.cooldownExempt ? "bg-custard/40 text-tkt-deep" : "bg-white text-tkt-faint"
                    }`}
                  >
                    {s.cooldownExempt ? "no cooldown" : "cooldown"}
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
