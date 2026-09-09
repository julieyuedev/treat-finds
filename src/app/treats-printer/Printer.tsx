"use client";

import type React from "react";
import { useEffect, useRef, useState } from "react";

import { TreatIcon, type TreatKind } from "./TreatIcon";

export type Pick = {
  name: string;
  source: string;
  blurb: string;
  icon: TreatKind;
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
// The approving half of the stamp. Every one of these is short enough to hold
// one line at stamp size and is something a person would actually say out loud.
// The disapproving half stays fixed at "not worth it": a stable negative makes
// the rotating positives read as different flavours of yes, and one deadpan
// line landing against a sweet set is funnier than varying both.
const GOOD_STAMPS = [
  "yum",
  "cute",
  "tasty",
  "sweet",
  "lovely",
  "so good",
  "so cute",
  "good one",
  "a keeper",
  "delicious",
  "a delight",
  // Longest in the pool at 14 characters. It reads as a verdict rather than a
  // reaction, which suits an episode where the treat took real time to arrive.
  "worth the wait",
] as const;

// How long the paper feeds, and the single definition of it.
//
// This number used to live twice: here, and again as the animation duration on
// .prt-out--feeding in globals.css. Raising it to 1500 here and leaving the CSS
// at 840ms meant the paper finished feeding and then the slip kept flicking for
// another two thirds of a second with nothing else moving. The component now
// pushes it into CSS as --prt-print-ms so the two cannot disagree.
//
// 840ms is the paper's own pace, which was right all along; the reel just
// needed more frames rather than more time.
const PRINT_MS = 840;

// How many treats flash past before it lands, and how hard the reel brakes.
//
// Sixteen over 840ms opens near 39 frames a second and brakes to 10. Reading an
// individual name is not the point and never was; seeing the thing change is.
// An earlier pass optimised for legibility, got 14 frames a second, and read as
// sluggish.
const REEL_STEPS = 16;
const REEL_BRAKE = 3;

/**
 * Gaps between reel frames, decelerating, summing to `totalMs`.
 *
 * Quadratic ease-out on the gap length rather than on position: each pause is
 * longer than the last, so the reel visibly slows before it stops. Weights are
 * normalised to the target duration, so changing PRINT_MS or REEL_STEPS cannot
 * drift the reel out of sync with the paper.
 */
function reelSchedule(totalMs: number, steps: number): number[] {
  const raw = Array.from({ length: steps }, (_, i) => 1 + REEL_BRAKE * (i / (steps - 1)) ** 2);
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((w) => (w / sum) * totalMs);
}

export function Printer({ picks }: { picks: Pick[] }) {
  const [current, setCurrent] = useState<Pick | null>(null);
  const [printing, setPrinting] = useState(false);
  const [run, setRun] = useState(0);
  // 0 none, 1 approving, 2 not worth it. Tapping the receipt cycles them.
  // The verdict is on the treat rather than on the machine's decision: a
  // stamp on a receipt reads as a status, and "good call" left it unclear
  // whose call was being praised.
  const [verdict, setVerdict] = useState(0);
  // The last two treats drawn, newest first, so a third repeat can be barred.
  const lastPicks = useRef<[string | null, string | null]>([null, null]);
  // Which approving word this printed treat gets. Drawn once when it prints
  // rather than on each tap, so the stamp cannot change halfway through a take.
  // Which approving word is on the stamp, held as an index so tapping can
  // walk the list. A fresh print draws at random; cycling back around to the
  // approving state steps to the next one, so a specific word is reachable
  // without re-rolling the treat.
  const [wordIdx, setWordIdx] = useState(0);
  const goodWord = GOOD_STAMPS[wordIdx % GOOD_STAMPS.length];
  // What the slip shows while the paper is feeding. The machine has already
  // decided by then; this is theatre, and the treat under it never changes.
  const [reelPick, setReelPick] = useState<Pick | null>(null);
  const reelTimer = useRef<number | null>(null);
  const [note, setNote] = useState(false);
  const [calmed, setCalmed] = useState(false);

  // Start hidden and reveal only for visitors who have not dismissed it.
  // Starting visible meant returning visitors watched it paint and then
  // vanish once localStorage was read.
  useEffect(() => {
    if (window.localStorage.getItem("prt-note-hidden") !== "1") setNote(true);
  }, []);

  function hideNote() {
    window.localStorage.setItem("prt-note-hidden", "1");
    setNote(false);
  }

  function print() {
    if (printing || picks.length === 0) return;
    // A fair coin repeats, and on a short list it repeats often enough to look
    // broken on camera. Two of the same in a row is chance; a third is a bug as
    // far as a viewer is concerned, so the twice-drawn treat sits the next one
    // out. Falls back to the full list when it is the only pick there is.
    const [a, b] = lastPicks.current;
    const banned = a && b && a === b ? a : null;
    const pool = banned ? picks.filter((pk) => pk.name !== banned) : picks;
    const chosen = (pool.length > 0 ? pool : picks)[
      Math.floor(Math.random() * (pool.length > 0 ? pool.length : picks.length))
    ];
    lastPicks.current = [chosen.name, a ?? null];
    // Never the same approving word twice running; on eleven words a repeat is
    // rare but it is exactly the kind of thing that reads as broken on camera.
    setWordIdx((prev) => {
      const options = GOOD_STAMPS.map((_, i) => i).filter((i) => i !== prev % GOOD_STAMPS.length);
      return options[Math.floor(Math.random() * options.length)];
    });
    setCurrent(chosen);
    setRun((n) => n + 1);
    setCalmed(false);
    setVerdict(0);
    setPrinting(true);
    window.setTimeout(() => setPrinting(false), PRINT_MS);

    // Flicking through the whole ticket while the paper feeds. A real printer
    // does not reconsider mid-page; the point is the suspense, not the realism.
    // Anyone who has asked for less motion gets the answer with no theatre,
    // since a rapid flicker is the part of this that could bother someone.
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setReelPick(chosen);
      return;
    }
    const schedule = reelSchedule(PRINT_MS, REEL_STEPS);
    const randomPick = () => picks[Math.floor(Math.random() * picks.length)];
    let step = 0;
    const advance = () => {
      step += 1;
      if (step >= schedule.length) {
        // Land on the real one before `printing` flips, so the paper stopping
        // and the reel stopping are the same moment rather than two.
        setReelPick(chosen);
        return;
      }
      setReelPick(randomPick());
      reelTimer.current = window.setTimeout(advance, schedule[step]);
    };
    setReelPick(randomPick());
    reelTimer.current = window.setTimeout(advance, schedule[0]);
  }

  // A print left running when the page closes would set state on a gone
  // component.
  useEffect(() => () => {
    if (reelTimer.current) window.clearTimeout(reelTimer.current);
  }, []);

  // none -> approving -> not worth it -> none. Landing on approving steps to
  // the next word, so tapping around the cycle walks the whole list rather
  // than showing whatever the print happened to draw. The word holds steady
  // while the stamp is sitting on screen; it only moves on a deliberate tap.
  function cycleVerdict() {
    // Both updates are issued from the handler rather than nesting one inside
    // the other's updater. A state setter called from inside an updater is a
    // side effect in a function React expects to be pure, and it double-fired
    // under StrictMode: the word advanced two places per tap and half the list
    // was unreachable.
    const next = (verdict + 1) % 3;
    setVerdict(next);
    if (next === 1) setWordIdx((i) => (i + 1) % GOOD_STAMPS.length);
  }

  // While the paper feeds the slip shows the reel; once it stops it shows the
  // treat the machine actually chose. The last reel frame is already `current`,
  // so the handover is invisible.
  const shown = printing ? reelPick ?? current : current;

  if (picks.length === 0) {
    return (
      <p className="rounded-2xl border-2 border-tkt-line bg-tkt-paper p-6 text-center text-sm text-tkt-deep/80">
        Out of paper. Run the radar and come back.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-5 py-2">
      <div
        className={`prt ${printing ? "prt--printing" : ""}`}
        style={{ "--prt-print-ms": `${PRINT_MS}ms` } as React.CSSProperties}
      >
        <span className="prt-foot left-8" aria-hidden="true" />
        <span className="prt-foot right-8" aria-hidden="true" />
        {/* Secretly pattable: clicking calms her back to round eyes, but
            nothing advertises it. Decorative to assistive tech; the easter
            egg is visual-only by design. */}
        <svg className="prt-flan" viewBox="0 0 48 44" aria-hidden="true" onClick={() => setCalmed(true)}>
          {/* The puddle keeps its line but in a lighter plum, sitting about
              40% of the way from Phil's outline colour toward the berry. It
              still reads as sauce rather than a second solid object, but the
              shape holds its edge against the cloth. */}
          <path
            d="M7 36 q-4 -4 3 -6 q0 -3 7 -3 h14 q8 0 9 3 q7 2 4 6 q2 4 -7 5 q-6 1 -13 1 q-8 0 -13 -1 q-7 -1 -4 -5 z"
            fill="#f2a93b"
            stroke="#6e2143"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M11 33 q0 -22 13 -22 q13 0 13 22 q-4 3.5 -13 3.5 q-9 0 -13 -3.5 z"
            fill="#fff2d6"
            stroke="#4a1230"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M12.8 21 q1.2 -10 11.2 -10 q10 0 11.2 10 q-2.4 2.2 -4.9 0.7 q-2 2.5 -4.5 0.5 q-2.3 2.3 -4.5 0 q-2.3 2.1 -4.5 -0.5 q-2.6 1.5 -4 -0.7 z"
            fill="#f2a93b"
            stroke="#4a1230"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          <ellipse cx="24" cy="12.2" rx="8" ry="2.6" fill="#e79a2b" stroke="#4a1230" strokeWidth="1.3" />
          {/* Phil's cream fluff ball is packed away for the summer. Put it
              back when the weather turns: restore the two paths below, the
              white tuft and the swirl drawn on it.

          <path
            d="M24 1.2 q5.6 1.8 4.8 6.2 q2.8 1 0.6 3.4 h-10.8 q-2.2 -2.4 0.6 -3.4 q-0.8 -4.4 4.8 -6.2 z"
            fill="#fffdf7"
            stroke="#4a1230"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          <path d="M24 2.4 q2.4 2.4 0.8 5.2 M21.6 5.8 q1.4 1.5 4.6 1.3" fill="none" stroke="#4a1230" strokeWidth="1" strokeLinecap="round" />
          */}
          {printing ? (
            <g stroke="#4a1230" strokeWidth="1.5" strokeLinecap="round" fill="none">
              <path d="M15.5 26.5 l4.5 1.6 l-4.5 1.6" />
              <path d="M32.5 26.5 l-4.5 1.6 l4.5 1.6" />
              <path d="M21.5 32.5 l5 0" />
            </g>
          ) : current && !calmed ? (
            <g stroke="#4a1230" strokeWidth="1.6" strokeLinecap="round" fill="none">
              <path d="M16 28.5 q2.2 -2.8 4.4 0" />
              <path d="M27.6 28.5 q2.2 -2.8 4.4 0" />
              <path d="M21.5 31.5 q2.5 2.6 5 0" />
            </g>
          ) : (
            <g>
              <g className="prt-eye">
                <circle cx="18" cy="28" r="2.3" fill="#4a1230" />
                <circle cx="18.8" cy="27.2" r="0.75" fill="#fffdf7" />
              </g>
              <g className="prt-eye">
                <circle cx="30" cy="28" r="2.3" fill="#4a1230" />
                <circle cx="30.8" cy="27.2" r="0.75" fill="#fffdf7" />
              </g>
              <path d="M22.5 31.5 q1.5 1.7 3 0" stroke="#4a1230" strokeWidth="1.4" strokeLinecap="round" fill="none" />
            </g>
          )}
          <circle cx="13.8" cy="30.5" r="1.7" fill="#f2b9b3" />
          <circle cx="34.2" cy="30.5" r="1.7" fill="#f2b9b3" />
        </svg>
        {/* Phil thinks the machine's status instead of the front panel
            printing it. A thought bubble rather than speech: he has never
            said anything out loud and should not start now. */}
        {(printing || current) && (
          <span className="prt-think" aria-hidden="true">
            {printing ? "printing…" : "order printed"}
          </span>
        )}
        <span className="prt-sparkle -left-3 -top-3" aria-hidden="true">✦</span>
        <span className="prt-sparkle -right-2 top-8 text-[9px]" aria-hidden="true">✦</span>
        <span className="prt-sparkle left-8 -top-5 text-[8px]" aria-hidden="true">✧</span>
        <div className="prt-top">
          {/* Vent grille in the top plane. The top face's side edges slope
              22px over 44px, about 26.5 degrees, so the whole grille skews
              by exactly that: slot sides parallel the machine's left edge,
              slot ends stay horizontal like the front/back edges, and the
              sheared caps read as foreshortening. Inset shading only. */}
          <svg className="prt-vents" viewBox="0 0 60 18" aria-hidden="true">
            <g transform="translate(8 0) skewX(-26.5)">
              {[7, 16.5, 26, 35.5, 45].map((x, i) => (
                <g key={x} transform={`rotate(${(i - 2) * -1.6} ${x + 2.5} 9.5)`}>
                  <rect x={x} y="3.5" width="5" height="11.5" rx="1.6" fill="rgba(179, 74, 102, 0.3)" />
                  <rect x={x} y="3.5" width="5" height="3" rx="1.5" fill="rgba(74, 18, 48, 0.16)" />
                </g>
              ))}
            </g>
          </svg>
          <span className={`prt-led ${printing ? "prt-led--on" : ""}`} aria-hidden="true" />
          <button onClick={print} disabled={printing} aria-label="Print a treat" title="Print a treat" className="prt-btn" />
        </div>
        <div className="prt-front">
          <span className="prt-sparkle right-9 top-2 text-[10px]" aria-hidden="true">✦</span>
          <span className="prt-sparkle right-5 top-6 text-[7px]" aria-hidden="true">✧</span>
          <div className="text-center font-mono text-[10px] uppercase tracking-[0.24em] text-tkt-deep/60">
            treats printer
          </div>

          <div className="prt-mouth mt-3">
            <div className="relative">
              <div className="prt-slot" />
              {current && shown && (
          <div key={run} className={`prt-out ${printing || current ? "prt-out--feeding" : ""}`} aria-live="polite">
            <div className="prt-curl">
            <div
              className="prt-receipt font-mono"
              onClick={cycleVerdict}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") cycleVerdict(); }}
              role="button"
              tabIndex={0}
              title={[goodWord, "Not worth it", "Clear the stamp"][verdict]}
            >
              <div className="border-b border-dashed border-tkt-line pb-1.5 text-center text-[8.5px] uppercase tracking-[0.2em] text-tkt-faint">
                order up!
              </div>
              <div className="mx-auto mt-2 grid h-10 w-10 place-items-center rounded-full bg-custard/60">
                <TreatIcon kind={shown.icon} className="h-7 w-7" />
              </div>
              {/* No source line: the slip is meant to read as a thing a
                  machine printed, and the printer does not cite. */}
              <p className="mt-1.5 text-center font-slab text-[14px] leading-tight text-tkt-deep">{shown.name}</p>
              <div
                className="mx-auto mb-0 mt-2.5 h-6 w-28 opacity-80"
                style={{
                  background:
                    "repeating-linear-gradient(90deg, #4a1230 0 2px, transparent 2px 5px, #4a1230 5px 6px, transparent 6px 10px)",
                }}
                aria-hidden="true"
              />
              <div className="pb-1" />
              {verdict > 0 && (
                <span className={`prt-stamp ${verdict === 2 ? "prt-stamp--bad" : ""}`}>
                  {verdict === 1 ? goodWord : "not worth it"}
                </span>
              )}
            </div>
            </div>
              </div>
              )}
            </div>
          </div>
          {/* Spacer where the model line and serial used to sit, so the
              front face keeps its proportions below the mouth. */}
          <div className="mt-2.5 h-[9px]" aria-hidden="true" />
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
