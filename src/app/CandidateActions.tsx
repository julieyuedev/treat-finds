"use client";

import { useState } from "react";

const KEY = "treat-radar-admin-secret";

/**
 * Per-candidate controls: the rationale accordion and the "made this" checkbox.
 *
 * The rationale runs 400+ characters, which buried the candidate name it was
 * meant to justify, so it collapses by default. The checkbox writes producedAt,
 * which is what feeds the venue-cooldown and theme-fatigue rules.
 */
export function CandidateActions({ name, why, produced }: { name: string; why?: string; produced: boolean }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(produced);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function toggle() {
    const next = !done;
    setBusy(true);
    setErr(null);
    setDone(next);
    try {
      const secret = typeof window === "undefined" ? "" : window.localStorage.getItem(KEY) ?? "";
      const res = await fetch("/api/items/produced", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
        body: JSON.stringify({ name, produced: next }),
      });
      if (!res.ok) {
        setDone(!next);
        const j = await res.json().catch(() => ({}));
        setErr(res.status === 401 ? "Add your admin secret on the Sources page first." : j.error || "Failed");
      }
    } catch {
      setDone(!next);
      setErr("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-stone-600">
          <input
            type="checkbox"
            checked={done}
            onChange={toggle}
            disabled={busy}
            className="h-3.5 w-3.5 accent-emerald-600"
          />
          {done ? "Made this" : "Mark as made"}
        </label>
        {why && (
          <button
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="text-xs text-stone-400 underline hover:text-stone-700"
          >
            {open ? "Hide why" : "Why this one"}
          </button>
        )}
      </div>
      {err && <p className="mt-1 text-xs font-medium text-red-600">{err}</p>}
      {open && why && <p className="mt-1.5 text-xs leading-relaxed text-stone-600">{why}</p>}
    </div>
  );
}
