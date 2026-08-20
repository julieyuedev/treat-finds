"use client";

import { useState } from "react";

export type DismissRow = { name: string; source: string; dismissed: boolean };

/**
 * "Don't regenerate" — one checkbox per treat the engine has proposed.
 *
 * Ticked means it never comes back: it sounded bad, or it is not available
 * anywhere near her. Everything left unticked stays in the pool, so a treat she
 * simply has not got round to keeps its chance of turning up again. That is the
 * default on purpose, because the common case is running out of time rather
 * than disliking the pick.
 */
export function DismissList({ rows }: { rows: DismissRow[] }) {
  const [state, setState] = useState(() => new Map(rows.map((r) => [r.name, r.dismissed])));
  const [busy, setBusy] = useState<string | null>(null);

  async function toggle(name: string) {
    const next = !state.get(name);
    setBusy(name);
    setState((m) => new Map(m).set(name, next));
    try {
      const res = await fetch("/api/items/dismiss", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, dismissed: next }),
      });
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      // Put the tick back where it was rather than leaving the row lying.
      setState((m) => new Map(m).set(name, !next));
    } finally {
      setBusy(null);
    }
  }

  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border-2 border-tkt-line bg-tkt-paper px-3 py-2 font-mono text-[11px] text-tkt-faint">
        nothing proposed yet
      </p>
    );
  }

  return (
    <ul className="space-y-1">
      {rows.map((r) => {
        const off = state.get(r.name) ?? false;
        return (
          <li
            key={r.name}
            className={`flex items-center gap-3 rounded-lg border-2 px-3 py-1.5 transition ${
              off ? "border-tkt-line/50 bg-tkt-paper/60" : "border-tkt-line bg-tkt-paper"
            }`}
          >
            <input
              type="checkbox"
              checked={off}
              disabled={busy === r.name}
              onChange={() => toggle(r.name)}
              aria-label={`Don't regenerate ${r.name}`}
              className="h-4 w-4 shrink-0 accent-berry"
            />
            <span className="min-w-0 flex-1">
              <span
                className={`block truncate font-slab text-[13px] ${
                  off ? "text-tkt-faint line-through" : "text-tkt-deep"
                }`}
              >
                {r.name}
              </span>
              <span className="block truncate font-mono text-[9px] uppercase tracking-[0.14em] text-tkt-faint">
                {r.source}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
