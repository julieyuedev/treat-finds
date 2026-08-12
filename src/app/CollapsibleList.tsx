"use client";

import { Children, ReactNode, useState } from "react";

/**
 * Shows the first `limit` children and hides the rest behind a toggle.
 *
 * The digest columns and the monitored-sources list both got long enough to
 * bury the thing you actually came to read. Server components can pass rendered
 * children straight through, so this stays presentational.
 */
export function CollapsibleList({
  children,
  limit,
  columns = 1,
  noun = "more",
}: {
  children: ReactNode;
  limit: number;
  columns?: 1 | 2;
  noun?: string;
}) {
  const [open, setOpen] = useState(false);
  const all = Children.toArray(children);
  const hidden = all.length - limit;
  const shown = open ? all : all.slice(0, limit);

  return (
    <div>
      <div className={columns === 2 ? "grid grid-cols-1 gap-x-3 gap-y-1.5 sm:grid-cols-2" : "space-y-3"}>
        {shown}
      </div>
      {hidden > 0 && (
        <button
          onClick={() => setOpen((v) => !v)}
          className="mt-2 w-full rounded-lg border-2 border-tkt-line/70 bg-white px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-tkt-deep/70 transition hover:bg-tkt-paper"
        >
          {open ? "Show less" : `Show ${hidden} ${noun} ↓`}
        </button>
      )}
    </div>
  );
}
