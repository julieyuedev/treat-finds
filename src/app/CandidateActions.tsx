"use client";

import { useState } from "react";

const KEY = "treats-radar-admin-secret";

/**
 * Per-candidate controls: the rationale accordion and the "made this" checkbox.
 *
 * The rationale runs 400+ characters, which buried the candidate name it was
 * meant to justify, so it collapses by default. The checkbox writes producedAt,
 * which is what feeds the venue-cooldown and theme-fatigue rules.
 */
export function CandidateActions({
  name,
  why,
  produced,
  lameness,
}: {
  name: string;
  why?: string;
  produced: boolean;
  lameness: number | null;
}) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(produced);
  const [rating, setRating] = useState<number | null>(lameness);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function rate(next: number | null) {
    const prev = rating;
    setRating(next);
    setErr(null);
    try {
      const secret = typeof window === "undefined" ? "" : window.localStorage.getItem(KEY) ?? "";
      const res = await fetch("/api/items/rate", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
        body: JSON.stringify({ name, lameness: next }),
      });
      if (!res.ok) {
        setRating(prev);
        const j = await res.json().catch(() => ({}));
        setErr(res.status === 401 ? "Add your admin secret on the Sources page first." : j.error || "Failed");
      }
    } catch {
      setRating(prev);
      setErr("Network error.");
    }
  }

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
      {/* Lameness rating. 1 = genuinely weird, 5 = boring. Clicking the active
          value clears it, so a misclick isn't permanent. */}
      <div className="mt-1.5 flex items-center gap-1">
        <span className="mr-0.5 text-[9px] uppercase tracking-wide text-ink-faint">Lame?</span>
        {[1, 2, 3, 4, 5].map((n) => {
          const active = rating === n;
          return (
            <button
              key={n}
              onClick={() => rate(active ? null : n)}
              aria-label={`Rate lameness ${n} of 5`}
              aria-pressed={active}
              title={n === 1 ? "Genuinely weird" : n === 5 ? "Boring" : `${n}`}
              className={`h-4 w-4 rounded-full text-[9px] font-bold leading-none transition ${
                active
                  ? n <= 2
                    ? "bg-mint text-ink"
                    : n === 3
                      ? "bg-custard text-ink"
                      : "bg-berry text-white"
                  : "bg-ink-faint/20 text-ink-faint hover:bg-ink-faint/40"
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>

      {err && <p className="mt-1 text-xs font-medium text-red-600">{err}</p>}
      {/* Capped and scrollable: cards share a row height, so an uncapped panel
          would stretch every neighbour in the row. */}
      {open && why && (
        <p className="mt-1.5 max-h-40 overflow-y-auto pr-1 text-xs leading-relaxed text-ink-soft">
          {why}
        </p>
      )}
    </div>
  );
}
