"use client";

import { useEffect, useState } from "react";

// The current ISO-ish week, used to let each browser sign once per week and
// to key the "signed already" memory.
function weekStamp(): string {
  const d = new Date();
  const jan1 = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - jan1.getTime()) / 86400000 + jan1.getDay() + 1) / 7);
  return `${d.getFullYear()}-w${week}`;
}

/**
 * Guest signatures at the bottom of the ticket. Visitors leave 2-3 letter
 * initials in robot-pen handwriting; the line shows only this week's names
 * (the server filters by week, so it empties itself every Monday) plus an
 * all-time count. One signature per browser per week.
 */
export function SignLine() {
  const [week, setWeek] = useState<string[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [signed, setSigned] = useState(false);
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSigned(window.localStorage.getItem(`tkt-signed-${weekStamp()}`) === "1");
    fetch("/api/sign")
      .then((r) => r.json())
      .then((j) => {
        setWeek(Array.isArray(j.week) ? j.week : []);
        setTotal(typeof j.total === "number" ? j.total : null);
      })
      .catch(() => {});
  }, []);

  async function submit() {
    const initials = val.trim().toUpperCase();
    if (!/^[A-Z]{2,3}$/.test(initials) || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/sign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ initials }),
      });
      if (res.ok) {
        setWeek((w) => [...w, initials]);
        setTotal((t) => (t === null ? t : t + 1));
        setSigned(true);
        window.localStorage.setItem(`tkt-signed-${weekStamp()}`, "1");
      }
    } catch {
      /* the pen skipped — no ceremony needed */
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 border-t border-dashed border-tkt-line pt-2.5">
      <div className="flex items-baseline justify-between">
        <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-tkt-faint">guest signatures</span>
        {total !== null && total > 0 && (
          <span className="font-mono text-[9px] text-tkt-faint">{total} so far</span>
        )}
      </div>
      <div className="mt-1 flex min-h-[22px] flex-wrap items-baseline gap-x-2 gap-y-0.5 border-b border-dotted border-tkt-line/70 pb-1">
        {week.map((s, i) => (
          <span
            key={`${s}-${i}`}
            className="tkt-hand text-[13px] text-berry"
            style={{ transform: `rotate(${((i * 7) % 5) - 2}deg)` }}
          >
            {s}
          </span>
        ))}
        {!signed && (
          <span className="ml-auto flex items-baseline gap-1">
            <input
              value={val}
              onChange={(e) => setVal(e.target.value.replace(/[^a-zA-Z]/g, "").slice(0, 3))}
              onKeyDown={(e) => {
                if (e.key === "Enter") submit();
              }}
              placeholder="✗ your initials"
              aria-label="Sign with your initials (2-3 letters)"
              className="tkt-hand w-[86px] bg-transparent text-[13px] text-tkt-deep placeholder:text-tkt-faint/70 focus:outline-none"
            />
            <button
              onClick={submit}
              disabled={busy || !/^[a-zA-Z]{2,3}$/.test(val.trim())}
              className="font-mono text-[10px] text-tkt-faint underline decoration-dotted hover:text-tkt-deep disabled:opacity-40"
            >
              sign
            </button>
          </span>
        )}
      </div>
    </div>
  );
}
