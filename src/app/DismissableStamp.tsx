"use client";

import { useEffect, useState } from "react";

/**
 * The "fresh finds" rubber stamp, dismissible. Clicking anywhere on it hides
 * it; the choice is remembered per run date, so a new digest brings a fresh
 * stamp back. No X badge: the whole sticker is the hit target, and the badge
 * was clutter on a thing that is meant to look taped on.
 */
export function DismissableStamp({ label, storageKey }: { label: string; storageKey: string }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (window.localStorage.getItem(storageKey) === "1") setHidden(true);
  }, [storageKey]);

  if (hidden) return null;

  function dismiss() {
    window.localStorage.setItem(storageKey, "1");
    setHidden(true);
  }

  return (
    <button type="button" className="tkt-stamp" onClick={dismiss} title="Hide stamp" aria-label={`${label}, hide stamp`}>
      {label}
    </button>
  );
}
