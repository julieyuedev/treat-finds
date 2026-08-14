"use client";

import { useState } from "react";

export type Pick = {
  name: string;
  source: string;
  hook: string;
  slot: string;
  hex: string;
  weirdness: number;
  emoji: string;
};

/**
 * Picks one thing to go get.
 *
 * The digest hands back 8-12 candidates and deciding between them is its own
 * small tax, so this removes the choice. It reads as a slot machine rather than
 * a wheel: a wheel needs every option legible at once, which stops working past
 * about six, and the reel also films better in a vertical crop.
 */
export function Wheel({ picks }: { picks: Pick[] }) {
  const [current, setCurrent] = useState<Pick | null>(null);
  const [spinning, setSpinning] = useState(false);

  function spin() {
    if (spinning || picks.length === 0) return;
    setSpinning(true);
    let ticks = 0;
    // Ease out: start fast, slow down, land. Fixed steps so the result is
    // decided by the last tick rather than by timing.
    const step = () => {
      setCurrent(picks[Math.floor(Math.random() * picks.length)]);
      ticks += 1;
      if (ticks < 18) {
        setTimeout(step, 60 + ticks * 18);
      } else {
        setSpinning(false);
      }
    };
    step();
  }

  if (picks.length === 0) {
    return (
      <p className="rounded-2xl border-2 border-tkt-line bg-tkt-paper p-6 text-center text-sm text-tkt-deep/80">
        Nothing to spin yet. Run the radar and come back.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-5">
      <div
        className="relative w-full max-w-sm overflow-hidden rounded-2xl border-2 border-tkt-line bg-tkt-paper shadow-[0_3px_0_rgba(179,74,102,.25)]"
        aria-live="polite"
      >
        <div
          className="grid h-48 place-items-center text-7xl transition-colors"
          style={{ background: current ? `${current.hex}1f` : "#ffe4d6" }}
        >
          <span className={spinning ? "animate-pulse" : ""}>{current ? current.emoji : "🎰"}</span>
        </div>
        <div className="p-4 text-center">
          <p className="font-slab text-lg leading-tight text-tkt-deep">
            {current ? current.name : "Press the button"}
          </p>
          <p className="mt-1 text-[11px] uppercase tracking-widest text-tkt-faint">
            {current ? current.source : "one thing, no deliberating"}
          </p>
          {current && !spinning && (
            <>
              <p className="mt-3 text-sm leading-snug text-tkt-deep/80">{current.hook}</p>
              <p className="mt-3 text-xs text-tkt-faint">
                {"★".repeat(Math.min(3, Math.max(1, current.weirdness)))} weirdness ·{" "}
                <span style={{ color: current.hex }}>{current.slot}</span>
              </p>
            </>
          )}
        </div>
      </div>

      <button
        onClick={spin}
        disabled={spinning}
        className="rounded-full border-2 border-tkt-deep bg-berry px-7 py-2.5 font-slab text-lg text-white shadow-[0_3px_0_rgba(179,74,102,.9)] transition active:translate-y-0.5 active:shadow-[0_1px_0_rgba(42,27,61,.9)] disabled:opacity-60"
      >
        {spinning ? "Picking…" : current ? "Again" : "Pick one for me"}
      </button>

      <p className="max-w-xs rounded-lg bg-white/70 px-3 py-1.5 text-center text-xs text-tkt-deep/80">
        Picks from the {picks.length} candidates in the latest run. Things you&apos;ve already
        filmed are left out.
      </p>
    </div>
  );
}
