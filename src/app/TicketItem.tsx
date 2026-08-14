"use client";

import { useState } from "react";

const KEY = "treat-radar-admin-secret";

export type TicketTag = "weird" | "new" | "consensus" | "season" | "look";

const TAG_STYLE: Record<TicketTag, string> = {
  weird: "bg-custard text-ink",
  new: "bg-orchid text-white",
  consensus: "bg-berry text-white",
  season: "bg-mint text-ink",
  look: "border border-tkt-line bg-white/80 text-tkt-deep",
};

/**
 * One line item on the counter ticket.
 *
 * Tapping the item crosses it off — a hand-drawn berry strikethrough — which
 * writes producedAt, the same ground truth the venue-cooldown and theme-fatigue
 * rules read. Tapping again undoes it. "more" expands to the photo, the
 * description, and the lameness rating, so the ticket face stays a receipt.
 */
export function TicketItem({
  name,
  line,
  source,
  tag,
  tagLabel,
  stars,
  imageUrl,
  why,
  permalink,
  produced,
  lameness,
}: {
  name: string;
  line: string;
  source: string;
  tag: TicketTag;
  tagLabel: string;
  stars: number;
  imageUrl?: string;
  why?: string;
  permalink?: string;
  produced: boolean;
  lameness: number | null;
}) {
  const [eaten, setEaten] = useState(produced);
  const [rating, setRating] = useState<number | null>(lameness);
  const [open, setOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  // The photo frame stays hidden until the image has real pixels, so a dead
  // URL never flashes an empty frame before onError hides it.
  const [imgLoaded, setImgLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function secret(): string {
    return typeof window === "undefined" ? "" : window.localStorage.getItem(KEY) ?? "";
  }

  async function post(url: string, body: object): Promise<boolean> {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${secret()}` },
      body: JSON.stringify(body),
    });
    if (res.status === 401) setErr("Only Julie can do that — sign in via the admin page first.");
    else if (!res.ok) setErr((await res.json().catch(() => ({}))).error || "Failed");
    return res.ok;
  }

  async function toggleEaten() {
    if (busy) return;
    const next = !eaten;
    setBusy(true);
    setErr(null);
    setEaten(next);
    try {
      if (!(await post("/api/items/produced", { name, produced: next }))) setEaten(!next);
    } catch {
      setEaten(!next);
      setErr("Network error.");
    } finally {
      setBusy(false);
    }
  }

  async function rate(next: number | null) {
    const prev = rating;
    setErr(null);
    setRating(next);
    try {
      if (!(await post("/api/items/rate", { name, lameness: next }))) setRating(prev);
    } catch {
      setRating(prev);
      setErr("Network error.");
    }
  }

  return (
    <div className="border-b border-dotted border-tkt-line/60 py-2.5">
      <button
        onClick={toggleEaten}
        title={eaten ? "Tap to un-cross" : "Tap to cross it off"}
        className="relative block w-full text-left"
      >
        <span className="flex items-baseline justify-between gap-2">
          <span
            className={`relative font-slab text-[15px] leading-tight transition-colors ${
              eaten ? "text-tkt-faint" : "text-tkt-deep"
            }`}
          >
            {name}
            {eaten && (
              <svg className="tkt-strike" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0,6 L100,6" pathLength={100} />
              </svg>
            )}
          </span>
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-wider ${TAG_STYLE[tag]}`}
          >
            {tagLabel}
          </span>
        </span>
        <span
          className={`mt-0.5 block font-mono text-[11px] leading-snug ${
            eaten ? "text-tkt-faint/70" : "text-tkt-deep/75"
          }`}
        >
          {line}
        </span>
      </button>

      <div className="mt-1 flex items-center justify-between">
        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-tkt-faint">{source}</span>
        <button
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="font-mono text-[10px] text-tkt-faint underline decoration-dotted hover:text-tkt-deep"
        >
          {open ? "less −" : "more +"}
        </button>
      </div>

      {open && (
        <div className="pt-2">
          {imageUrl && !imgFailed && (
            <div className={imgLoaded ? "tkt-photo" : "hidden"}>
              <span className="tkt-tape" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                alt={name}
                loading="lazy"
                onLoad={() => setImgLoaded(true)}
                onError={() => setImgFailed(true)}
                className="h-32 w-full object-cover"
              />
            </div>
          )}
          {why && <p className="font-sans text-[11.5px] leading-relaxed text-tkt-deep/80">{why}</p>}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] text-berry" aria-label={`weirdness ${stars} of 3`}>
              <span className="text-tkt-faint">weird-o-meter </span>
              {"★".repeat(stars)}
              <span className="text-tkt-line">{"★".repeat(Math.max(0, 3 - stars))}</span>
            </span>
            {permalink && (
              <a
                href={permalink}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-[10px] text-tkt-faint underline decoration-dotted hover:text-tkt-deep"
              >
                source ↗
              </a>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-1">
            <span className="mr-0.5 font-mono text-[9px] uppercase tracking-wide text-tkt-faint">Lame?</span>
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
                      : "bg-tkt-faint/30 text-tkt-deep/70 hover:bg-tkt-faint/50"
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {err && <p className="mt-1 font-mono text-[10px] text-berry">{err}</p>}
    </div>
  );
}
