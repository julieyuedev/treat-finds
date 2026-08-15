"use client";

import { useState } from "react";

export type Pick = {
  name: string;
  source: string;
  blurb: string;
  slot: string;
  hex: string;
  weirdness: number;
  emoji: string;
};

/**
 * The treat receipt printer, seen slightly from above like Julie's MUNBYN
 * reference: pink top face (trapezoid, button and LED live up there), cream
 * front face with the wordmark and slot, and the paper drapes down the front
 * toward the viewer with a touch of perspective. Pressing the button (or the
 * pill) picks one candidate and feeds a mini receipt out in 13 mechanical
 * steps while the body chatters. Each print remounts the paper path so the
 * animation replays.
 */
export function Printer({ picks }: { picks: Pick[] }) {
  const [current, setCurrent] = useState<Pick | null>(null);
  const [printing, setPrinting] = useState(false);
  const [run, setRun] = useState(0);

  function print() {
    if (printing || picks.length === 0) return;
    setCurrent(picks[Math.floor(Math.random() * picks.length)]);
    setRun((n) => n + 1);
    setPrinting(true);
    window.setTimeout(() => setPrinting(false), 1620);
  }

  if (picks.length === 0) {
    return (
      <p className="rounded-2xl border-2 border-tkt-line bg-tkt-paper p-6 text-center text-sm text-tkt-deep/80">
        Out of paper. Run the radar and come back.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-5 py-2">
      <div className={`prt ${printing ? "prt--printing" : ""}`}>
        <div className="prt-top">
          <span className={`prt-led ${printing ? "prt-led--on" : ""}`} aria-hidden="true" />
          <button onClick={print} disabled={printing} aria-label="Print a treat" title="Print a treat" className="prt-btn" />
        </div>
        <div className="prt-front">
          <div className="text-center font-mono text-[10px] uppercase tracking-[0.24em] text-tkt-deep/60">
            treat radar <span aria-hidden="true">✦</span>
          </div>
          <div className="mt-1 text-center font-mono text-[8.5px] uppercase tracking-[0.2em] text-tkt-deep/45">
            {printing ? "printing…" : current ? "order printed" : "ready"}
          </div>
          <div className="relative mt-3">
            <div className="prt-slot" />
            {current && (
          <div key={run} className={`prt-out ${printing || current ? "prt-out--feeding" : ""}`} aria-live="polite">
            <div className="prt-receipt font-mono">
              <div className="border-b border-dashed border-tkt-line pb-1.5 text-center text-[8.5px] uppercase tracking-[0.2em] text-tkt-faint">
                order up!
              </div>
              <div className="mx-auto mt-3 grid h-14 w-14 place-items-center rounded-full bg-tkt-line/40 text-3xl">
                <span aria-hidden="true">{current.emoji}</span>
              </div>
              <p className="mt-2.5 text-center font-slab text-[16px] leading-tight text-tkt-deep">{current.name}</p>
              <p className="mt-1.5 text-center text-[10.5px] leading-snug text-tkt-deep/75">{current.blurb}</p>
              <p className="mt-2.5 text-center text-[9px] uppercase tracking-[0.16em] text-tkt-faint">{current.source}</p>
              <div className="mt-2 flex items-center justify-center gap-2 text-[10px] text-berry">
                <span>{"★".repeat(Math.min(3, Math.max(1, current.weirdness)))}</span>
                <span style={{ color: current.hex }} className="text-[9px] uppercase tracking-wider">
                  {current.slot}
                </span>
              </div>
              <div
                className="mx-auto mb-0 mt-3 h-7 w-32 opacity-80"
                style={{
                  background:
                    "repeating-linear-gradient(90deg, #b34a66 0 2px, transparent 2px 5px, #b34a66 5px 6px, transparent 6px 10px)",
                }}
                aria-hidden="true"
              />
              <div className="pb-2" />
            </div>
                <div className="prt-tear" aria-hidden="true" />
              </div>
            )}
          </div>
          <div className="h-9" aria-hidden="true" />
        </div>
      </div>

      <button
        onClick={print}
        disabled={printing}
        className="rounded-full border-2 border-tkt-deep bg-berry px-7 py-2.5 font-slab text-lg text-white shadow-[0_3px_0_rgba(179,74,102,.9)] transition active:translate-y-0.5 active:shadow-[0_1px_0_rgba(42,27,61,.9)] disabled:opacity-60"
      >
        {printing ? "Printing…" : current ? "Print another" : "Print my treat"}
      </button>

      <p className="max-w-xs rounded-lg bg-white/70 px-3 py-1.5 text-center text-xs text-tkt-deep/80">
        Prints one of the {picks.length} treats from the order ticket. Things already served are
        left out.
      </p>
    </div>
  );
}
