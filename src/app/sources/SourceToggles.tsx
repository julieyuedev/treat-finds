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

// The secret lives in localStorage rather than a cookie so it never rides along
// on ordinary page loads of this public dashboard.
const KEY = "treat-radar-admin-secret";

export function SourceToggles({ sources }: { sources: SourceRow[] }) {
  const [secret, setSecret] = useState<string>(
    () => (typeof window === "undefined" ? "" : window.localStorage.getItem(KEY) ?? ""),
  );
  const [rows, setRows] = useState(sources);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Collapsed per kind — 43 sources in one column buried the toggles.
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  function saveSecret(v: string) {
    setSecret(v);
    if (typeof window !== "undefined") window.localStorage.setItem(KEY, v);
  }

  async function toggle(slug: string, field: "enabled" | "cooldownExempt", next: boolean) {
    setBusy(slug);
    setError(null);
    // Optimistic: flip immediately, roll back if the server disagrees.
    setRows((r) => r.map((s) => (s.slug === slug ? { ...s, [field]: next } : s)));
    try {
      const res = await fetch("/api/sources/toggle", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
        body: JSON.stringify({ slug, [field]: next }),
      });
      if (!res.ok) {
        setRows((r) => r.map((s) => (s.slug === slug ? { ...s, [field]: !next } : s)));
        const msg = await res.json().catch(() => ({}));
        setError(res.status === 401 ? "Wrong secret — change rejected." : msg.error || `Failed (${res.status})`);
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
      <div className="mb-5 rounded-xl border border-stone-200 bg-white p-4">
        <label className="block text-xs font-medium text-stone-600">Admin secret</label>
        <input
          type="password"
          value={secret}
          onChange={(e) => saveSecret(e.target.value)}
          placeholder="paste once, saved to this browser"
          className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
        />
        <p className="mt-1.5 text-xs text-stone-500">
          Required to change anything. Without it the list is read-only.
        </p>
        {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}
      </div>

      <p className="mb-3 text-sm text-stone-600">
        {onCount} of {rows.length} sources enabled. The runner fetches every enabled source on each
        run, so turning things off shortens the run and lowers cost.
      </p>

      {groups.map(([kind, list]) => {
        const isOpen = expanded[kind] ?? false;
        const shown = isOpen ? list : list.slice(0, 5);
        const hidden = list.length - shown.length;
        return (
        <section key={kind} className="mb-6">
          <h2 className="mb-2 text-sm font-bold text-stone-900">
            {KIND_LABEL[kind] ?? kind}{" "}
            <span className="font-normal text-stone-500">
              ({list.filter((s) => s.enabled).length}/{list.length})
            </span>
          </h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {shown.map((s) => (
              <div
                key={s.slug}
                className="flex items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-stone-900">{s.name}</p>
                  <p className="truncate text-xs text-stone-500">
                    @{s.ref}
                    {s.area ? ` · ${s.area}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => toggle(s.slug, "cooldownExempt", !s.cooldownExempt)}
                    disabled={!secret || busy === s.slug}
                    aria-pressed={s.cooldownExempt}
                    title={
                      s.cooldownExempt
                        ? "Exempt from the 30-day cooldown — can be featured again right away"
                        : "Benched for 30 days after you film here"
                    }
                    className={`rounded-full px-2 py-1 text-[10px] font-semibold transition disabled:opacity-40 ${
                      s.cooldownExempt ? "bg-sky-100 text-sky-800" : "bg-stone-100 text-stone-400"
                    }`}
                  >
                    {s.cooldownExempt ? "no cooldown" : "cooldown"}
                  </button>
                  <button
                    onClick={() => toggle(s.slug, "enabled", !s.enabled)}
                    disabled={!secret || busy === s.slug}
                    aria-pressed={s.enabled}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition disabled:opacity-40 ${
                      s.enabled ? "bg-emerald-100 text-emerald-800" : "bg-stone-100 text-stone-500"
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
              className="mt-2 w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-50"
            >
              Show {hidden} more ↓
            </button>
          )}
          {isOpen && list.length > 5 && (
            <button
              onClick={() => setExpanded((e) => ({ ...e, [kind]: false }))}
              className="mt-2 w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-50"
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
