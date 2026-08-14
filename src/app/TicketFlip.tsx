"use client";

import Link from "next/link";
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
      <span className="tkt-outline font-slab text-xl">{count}</span>
      <Link
        href="/spin"
        aria-label="Scan the barcode — spin for a random treat"
        title="scan me"
        className="tkt-barcode-v block transition-opacity hover:opacity-100"
        onClick={(e) => e.stopPropagation()}
      />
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
