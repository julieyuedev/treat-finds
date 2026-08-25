"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type TicketTag = "limited" | "season" | "consensus";

// Soft pastel tints so the pills sit inside the ticket's palette instead of
// shouting over it; text is a darker cut of each pill's own hue for contrast.
// Custard used to be on the title, the tags, the stub number and the fact
// labels at once, which is what made the ticket read as loud. It keeps the
// limited tag, since that is the one worth shouting about, and the rest of
// the page gives it up. Only one tag renders per row, so the fill sitting
// next to the outlined tags is a deliberate mismatch, not an oversight.
const TAG_STYLE: Record<TicketTag, string> = {
  limited: "bg-custard/35 text-[#8a6a10]",
  season: "border border-mint/70 text-[#1d7d63]",
  consensus: "border border-[#a53860]/60 text-[#a53860]",
};

type Mark = "none" | "circled" | "crossed";

// How close two taps have to be to count as one gesture. Used both for
// detecting a double tap and for ignoring its trailing half.
const DOUBLE_TAP_MS = 280;

/**
 * One line item on the counter ticket, interactive for everyone.
 *
 * Tapping cycles the pen marks: circle it (like circling on a menu) → cross
 * it out → clear. Marks persist per browser via localStorage so visitors can
 * play. The server calls behind cross-off and rating only stick for Julie's
 * signed-in session — a visitor's cross-off never benches a venue, and a
 * visitor's rating lands in VisitorVote, not in her taste calibration.
 * "more" opens a sticky-note memo overlay (bottom sheet on phones) with the
 * fact block and ratings, so the ticket face stays a receipt and never
 * changes size.
 */
export function TicketItem({
  name,
  line,
  source,
  tag,
  tagLabel,
  why,
  quote,
  permalink,
  produced,
  lameness,
  eatCount,
}: {
  name: string;
  line: string;
  source: string;
  tag?: TicketTag;
  tagLabel?: string;
  why?: string;
  quote?: string;
  permalink?: string;
  produced: boolean;
  lameness: number | null;
  eatCount: number;
}) {
  const [mark, setMark] = useState<Mark>(produced ? "crossed" : "none");
  // Mirror of mark for the tap-timing logic (state is stale inside timers).
  const markRef = useRef<Mark>(produced ? "crossed" : "none");
  const tapTimer = useRef<number | null>(null);
  // When a cross-out was last cleared, so the second tap of an undo gesture
  // does not get read as the start of a new one.
  const clearedAt = useRef(0);
  // Real geometry of the rendered title, measured with the Range API so pen
  // marks fit the text exactly: one strike per wrapped line, one circle
  // around the whole block. Remeasured on resize.
  const nameRef = useRef<HTMLSpanElement>(null);
  const [lineRects, setLineRects] = useState<{ left: number; top: number; width: number; height: number }[]>([]);
  const [rating, setRating] = useState<number | null>(lameness);
  const [eats, setEats] = useState(eatCount);
  const [ate, setAte] = useState(false);
  const [open, setOpen] = useState(false);
  // null until a cross-off has been attempted. False means the pen mark is
  // real but the database never heard about it, which on refresh looks like
  // the mark reverting on its own.
  const [saved, setSaved] = useState<boolean | null>(null);

  // This browser's own marks and vote, restored after hydration. The DB's
  // produced flag (Julie's ground truth) wins over a stale local mark.
  useEffect(() => {
    if (!produced) {
      const m = window.localStorage.getItem(`tkt-mark-${name}`);
      if (m === "circled" || m === "crossed") {
        setMark(m);
        markRef.current = m;
      }
    }
    if (lameness === null) {
      const v = Number(window.localStorage.getItem(`tkt-vote-${name}`));
      if (v >= 1 && v <= 5) setRating(v);
    }
    setAte(window.localStorage.getItem(`tkt-eat-${name}`) === "1");
  }, [name, produced, lameness]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  useLayoutEffect(() => {
    if (mark === "none") {
      setLineRects([]);
      return;
    }
    const el = nameRef.current;
    if (!el) return;
    const measure = () => {
      const textNode = Array.from(el.childNodes).find((n) => n.nodeType === Node.TEXT_NODE);
      if (!textNode) return;
      const range = document.createRange();
      range.selectNodeContents(textNode);
      const host = el.getBoundingClientRect();
      setLineRects(
        Array.from(range.getClientRects())
          .filter((r) => r.width > 1)
          .map((r) => ({ left: r.left - host.left, top: r.top - host.top, width: r.width, height: r.height })),
      );
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [mark, name]);

  const blockBounds =
    lineRects.length === 0
      ? null
      : {
          left: Math.min(...lineRects.map((r) => r.left)),
          top: Math.min(...lineRects.map((r) => r.top)),
          right: Math.max(...lineRects.map((r) => r.left + r.width)),
          bottom: Math.max(...lineRects.map((r) => r.top + r.height)),
        };

  // Fire-and-forget by design: a visitor's cross-off is meant to be local pen
  // play, so a failure must not interrupt it. But silence is not the same as
  // graceful. This used to swallow every outcome identically, and then muted
  // 401 specifically as "expected" - which is precisely the case where the
  // mark does nothing and the page still acts like it worked. Refreshing then
  // resurrected the old state with no explanation.
  //
  // The mark stays either way. It just stops pretending it was saved.
  function post(url: string, body: object) {
    return fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
      .then((res) => {
        if (!res.ok) {
          console.warn(`[ticket] ${url} returned ${res.status} for "${name}" - this device only`);
        }
        return res.ok;
      })
      .catch((e) => {
        console.warn(`[ticket] ${url} failed for "${name}"`, e);
        return false;
      });
  }

  function applyMark(next: Mark) {
    setMark(next);
    window.localStorage.setItem(`tkt-mark-${name}`, next);
    // A cross-off is the only mark with a server side to it, so it is the only
    // one that can quietly fail to save.
    const crossing = next === "crossed";
    const clearing = next === "none" && markRef.current === "crossed";
    if (crossing || clearing) {
      post("/api/items/produced", { name, produced: crossing }).then((ok) => setSaved(ok));
    }
    markRef.current = next;
  }

  // Single tap toggles the circle; a quick double tap goes straight to the
  // cross-out (it never passes through the circle). Tapping a crossed item
  // clears it immediately, no double-tap logic in the way.
  function tap() {
    const current = markRef.current;
    if (current === "crossed") {
      if (tapTimer.current) {
        window.clearTimeout(tapTimer.current);
        tapTimer.current = null;
      }
      applyMark("none");
      // Crossing takes two taps, so undoing it gets double-tapped out of habit.
      // Without this guard the second tap started the circle timer and 280ms
      // later drew a circle, which reads as "still marked" and persisted. The
      // item looked like it refused to uncross.
      clearedAt.current = Date.now();
      return;
    }
    // Second half of a double tap aimed at undoing a cross-out. Swallow it.
    if (Date.now() - clearedAt.current < DOUBLE_TAP_MS) return;
    if (tapTimer.current) {
      window.clearTimeout(tapTimer.current);
      tapTimer.current = null;
      applyMark("crossed");
      return;
    }
    tapTimer.current = window.setTimeout(() => {
      tapTimer.current = null;
      applyMark(current === "circled" ? "none" : "circled");
    }, DOUBLE_TAP_MS);
  }

  function rate(next: number | null) {
    setRating(next);
    if (next === null) window.localStorage.removeItem(`tkt-vote-${name}`);
    else window.localStorage.setItem(`tkt-vote-${name}`, String(next));
    post("/api/items/rate", { name, lameness: next });
  }

  return (
    <div className="border-b border-dotted border-tkt-line/60 py-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <button
          onClick={tap}
          title={
            mark === "crossed" ? "Tap to clear" : "Tap to circle, double-tap to cross off"
          }
          className="min-w-0 text-left"
        >
          <span
            ref={nameRef}
            className={`relative font-slab text-[15px] leading-tight transition-colors ${
              mark === "crossed" ? "text-tkt-faint" : "text-tkt-deep hover:text-berry"
            }`}
          >
            {name}
            {mark === "circled" && blockBounds && (
              <svg
                className="tkt-circle"
                style={{
                  left: blockBounds.left - 10,
                  top: blockBounds.top - 5,
                  width: blockBounds.right - blockBounds.left + 22,
                  height: blockBounds.bottom - blockBounds.top + 10,
                }}
                viewBox="0 0 100 20"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M14,4 C36,1 80,1 91,6 C99,10 95,16 72,18 C46,20 9,19 5,13 C2,8 20,4 44,3"
                  pathLength={320}
                />
              </svg>
            )}
            {mark === "crossed" &&
              lineRects.map((r, i) => (
                <svg
                  key={i}
                  className="tkt-strike"
                  style={{ left: r.left - 4, top: r.top, width: r.width + 12, height: r.height }}
                  viewBox="0 0 100 12"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path d="M0,5.4 L100,5.4" pathLength={100} style={{ animationDelay: `${i * 0.16}s` }} />
                </svg>
              ))}
          </span>
        </button>
        {tag && tagLabel && (
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-wider ${TAG_STYLE[tag]}`}
          >
            {tagLabel}
          </span>
        )}
      </div>
      <span
        className={`mt-0.5 block font-mono text-[11px] leading-snug ${
          mark === "crossed" ? "text-tkt-faint/70" : "text-tkt-deep/75"
        }`}
      >
        {line}
      </span>

      {/* The source used to sit here. On a ticket of eight it was eight more
          lines of small caps competing with the treat names, so it moved to
          the note card where there is room to name it and link it. */}
      <div className="mt-1 flex items-center justify-between gap-2">
        {/* Only ever appears after a cross-off that did not save. Without it
            the mark looks applied, the page looks fine, and the old state
            comes back on refresh with nothing to explain why. */}
        {saved === false ? (
          <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-berry/70">
            this device only
          </span>
        ) : (
          <span />
        )}
        <button
          onClick={() => setOpen(true)}
          aria-expanded={open}
          className="font-mono text-[10px] text-tkt-faint underline decoration-dotted hover:text-tkt-deep"
        >
          more
        </button>
      </div>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="tkt-memo-layer"
            role="dialog"
            aria-modal="true"
            aria-label={`${name} details`}
            onClick={() => setOpen(false)}
          >
            <div className="tkt-memo" onClick={(e) => e.stopPropagation()}>
              <span className="tkt-memo-tape" aria-hidden="true" />
              <span className="absolute bottom-2 right-3 text-[11px] text-[#ffc93c]" aria-hidden="true">✦</span>
              <span className="absolute bottom-5 right-8 text-[7px] text-[#ffc93c]" aria-hidden="true">✧</span>
              <button className="tkt-stamp-x" aria-label="Close" onClick={() => setOpen(false)} />
              <p className="pr-4 font-slab text-[16px] leading-tight text-tkt-deep">{name}</p>
              <p className="mt-1 font-mono text-[10.5px] leading-snug text-tkt-deep/75">{line}</p>
              <div className="mt-3">
          {why &&
            (() => {
              const lines = why.split("\n").map((l) => l.trim()).filter(Boolean);
              const facts = lines.map((l) => {
                const m = l.match(/^(What|Spotted|Get it|Ends):\s*(.+)$/i);
                return m ? { k: m[1].toLowerCase(), v: m[2] } : null;
              });
              if (facts.length > 0 && facts.every(Boolean)) {
                return (
                  <dl className="space-y-1">
                    {(facts as { k: string; v: string }[]).map((f, i) => (
                      <div key={i} className="flex gap-2">
                        <dt
                          // self-start, or the flex row stretches the label to the full
                          // height of a wrapped value and the custard swipe grows with it.
                          className={`w-14 shrink-0 self-start pt-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-tkt-faint ${
                            f.k === "spotted" ? "tkt-hilite w-fit min-w-[3.5rem] text-[#8a6a10]" : ""
                          }`}
                        >
                          {f.k}
                        </dt>
                        <dd className="min-w-0 font-sans text-[11.5px] leading-snug text-tkt-deep/80">{f.v}</dd>
                      </div>
                    ))}
                  </dl>
                );
              }
              return <p className="font-sans text-[11.5px] leading-relaxed text-tkt-deep/80">{why}</p>;
            })()}
          {quote && (
            <p className="tkt-hand mt-3 border-t border-dashed border-tkt-line/60 pt-2 text-[12px] leading-snug text-tkt-deep/75">
              {quote}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <button
              onClick={() => {
                const next = !ate;
                setAte(next);
                setEats((n) => Math.max(0, n + (next ? 1 : -1)));
                if (next) window.localStorage.setItem(`tkt-eat-${name}`, "1");
                else window.localStorage.removeItem(`tkt-eat-${name}`);
                post("/api/items/eat", next ? { name } : { name, undo: true });
              }}
              aria-pressed={ate}
              title={ate ? "Tap to take it back" : "Tap if you'd eat this"}
              className={`font-mono text-[10px] transition ${ate ? "text-mint" : "text-tkt-faint hover:text-tkt-deep"}`}
            >
              ✓{eats > 0 ? ` ${eats}` : ""} would eat
            </button>
            {/* Named rather than the generic "source", so the card says where
                the find came from and the underline and arrow make it obvious
                the name itself is the link. */}
            {permalink ? (
              <a
                href={permalink}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 truncate font-mono text-[10px] uppercase tracking-[0.12em] text-tkt-faint underline decoration-dotted underline-offset-2 hover:text-tkt-deep"
              >
                {source} ↗
              </a>
            ) : (
              <span className="min-w-0 truncate font-mono text-[10px] uppercase tracking-[0.12em] text-tkt-faint">
                {source}
              </span>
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
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
