"use client";

import { useEffect, useState } from "react";

export type Pick = {
  name: string;
  source: string;
  blurb: string;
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
  const [note, setNote] = useState(true);

  useEffect(() => {
    if (window.localStorage.getItem("prt-note-hidden") === "1") setNote(false);
  }, []);

  function hideNote() {
    window.localStorage.setItem("prt-note-hidden", "1");
    setNote(false);
  }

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
        {printing && (
          <span className="prt-bubble font-mono text-[9px] lowercase tracking-wide text-[#4a1230]">printing…</span>
        )}
        <span className="prt-foot left-8" aria-hidden="true" />
        <span className="prt-foot right-8" aria-hidden="true" />
        <span className="prt-sparkle -left-3 -top-3" aria-hidden="true">✦</span>
        <span className="prt-sparkle -right-2 top-8 text-[9px]" aria-hidden="true">✦</span>
        <span className="prt-sparkle left-8 -top-5 text-[8px]" aria-hidden="true">✧</span>
        <div className="prt-top">
          {/* The slits lean toward the MACHINE's vanishing axis, not their own
              center: the group sits left of the centerline, so every back end
              shifts right, the leftmost most, forming a soft parallelogram
              embedded in the receding top plane. */}
          <svg className="prt-vents" viewBox="0 0 60 18" aria-hidden="true">
            {[8, 17.5, 27, 36.5, 46].map((bx) => {
              const tx = bx + 5.8 - (bx - 8) * 0.055;
              return (
                <line
                  key={bx}
                  x1={tx + 3}
                  y1="2.2"
                  x2={bx + 3}
                  y2="15.8"
                  stroke="rgba(214, 125, 142, 0.55)"
                  strokeWidth="2.7"
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
          <span className={`prt-led ${printing ? "prt-led--on" : ""}`} aria-hidden="true" />
          <button onClick={print} disabled={printing} aria-label="Print a treat" title="Print a treat" className="prt-btn" />
        </div>
        <div className="prt-front">
          <span className="prt-label" aria-hidden="true">fresh treats</span>
          <span className="prt-sparkle right-9 top-2 text-[10px]" aria-hidden="true">✦</span>
          <span className="prt-sparkle right-5 top-6 text-[7px]" aria-hidden="true">✧</span>
          <div className="text-center font-mono text-[10px] uppercase tracking-[0.24em] text-tkt-deep/60">
            treats radar
          </div>
          <div className="mt-1 text-center font-mono text-[8.5px] uppercase tracking-[0.2em] text-tkt-deep/45">
            {printing ? "printing…" : current ? "order printed" : "ready"}
          </div>
          <div className="prt-mouth mt-3">
            <div className="relative">
              <div className="prt-slot" />
              {current && (
          <div key={run} className={`prt-out ${printing || current ? "prt-out--feeding" : ""}`} aria-live="polite">
            <div className="prt-curl">
            <div className="prt-receipt font-mono">
              <div className="border-b border-dashed border-tkt-line pb-1.5 text-center text-[8.5px] uppercase tracking-[0.2em] text-tkt-faint">
                order up!
              </div>
              <div className="mx-auto mt-2.5 grid h-12 w-12 place-items-center rounded-full bg-custard/60 text-2xl">
                <span aria-hidden="true">{current.emoji}</span>
              </div>
              <p className="mt-2 text-center font-slab text-[16px] leading-tight text-tkt-deep">{current.name}</p>
              <p className="mt-2 text-center text-[9px] uppercase tracking-[0.16em] text-tkt-faint">{current.source}</p>
              <div
                className="mx-auto mb-0 mt-2.5 h-6 w-28 opacity-80"
                style={{
                  background:
                    "repeating-linear-gradient(90deg, #4a1230 0 2px, transparent 2px 5px, #4a1230 5px 6px, transparent 6px 10px)",
                }}
                aria-hidden="true"
              />
              <div className="pb-1" />
            </div>
            </div>
              </div>
              )}
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between font-mono text-[7.5px] uppercase tracking-[0.18em] text-tkt-faint/80">
            <span>model tr-01 · austin, tx</span>
            <span className="prt-serial" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Fixed-height slot the note floats over: X-ing the note out leaves
          bare gingham, and nothing below reflows because the slot keeps its
          size either way. */}
      <div className="relative mt-2 h-11 w-full max-w-xs">
        {note && (
          <div
            onClick={hideNote}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") hideNote(); }}
            title="Hide note"
            className="prt-note absolute inset-x-0 top-0 cursor-pointer rounded-lg bg-white/70 px-3 py-1.5 text-center text-xs text-tkt-deep/80"
          >
            Press the button on the machine. Prints one of the {picks.length} treats on the order
            ticket.
            <span className="tkt-stamp-x" aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  );
}
