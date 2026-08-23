"use client";

import { useState, type ReactNode } from "react";

/**
 * The flippable ticket card. The front (paper) comes in as children; the back
 * is the robot's handwritten note, server-rendered and passed in. Tapping the
 * stub flips the whole card; tapping anywhere on the back flips it home. The
 * barcode is its own easter egg — it scans you straight to the slot machine —
 * so its click never reaches the stub's flip handler.
 */
export function TicketFlip({ children, back, count }: { children: ReactNode; back: ReactNode; count: number }) {
  const [flipped, setFlipped] = useState(false);

  const stub = (
    <div
      className="tkt-stub cursor-pointer font-mono"
      role="button"
      tabIndex={0}
      title={flipped ? "Flip back over" : "Flip the ticket over"}
      onClick={() => setFlipped((f) => !f)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") setFlipped((f) => !f);
      }}
    >
      <span className="tkt-vertical text-[9px] uppercase text-tkt-deep">fresh finds ✦</span>
      {/* Outlined, not highlighted: custard was doing three different jobs
          on one screen, so the count borrows the tags' berry outline. */}
      <span className="tkt-count font-slab text-xl">{count}</span>
      <span className="tkt-barcode-v block" title="Flip the ticket over" aria-hidden="true">
        <svg viewBox="0 0 20 84" width="20" height="84">
          {[0, 5, 11, 17, 25, 30, 36, 44, 49, 57, 62, 68, 76, 81].map((y, i) => (
            <rect key={y} x="0" y={y} width="20" height={i % 3 === 1 ? 1.6 : i % 3 === 2 ? 2.4 : 3.2} fill="#4a1230" />
          ))}
        </svg>
      </span>
    </div>
  );

  return (
    <div className={`tkt-flip ${flipped ? "tkt-flip--flipped" : ""}`}>
      <div className="tkt-face">
        <div className="tkt-body">
          {children}
          {stub}
        </div>
      </div>
      <div
        className="tkt-face tkt-face--back cursor-pointer"
        onClick={() => setFlipped(false)}
        title="Tap to flip back"
      >
        <div className="tkt-body h-full">{back}</div>
      </div>
    </div>
  );
}
