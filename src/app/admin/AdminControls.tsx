"use client";

import { useEffect, useState } from "react";

type RunStatus = {
  known: boolean;
  running: boolean;
  runs: { id: number; status: string; elapsedSec: number; url: string }[];
  last?: { id: number; conclusion: string | null; url: string } | null;
};

function mmss(sec: number): string {
  const m = Math.floor(sec / 60);
  return m >= 1 ? `${m}m ${String(sec % 60).padStart(2, "0")}s` : `${sec}s`;
}

/**
 * Backstage controls: run the radar on demand, pause or resume the Sun/Wed
 * schedule. Auth rides on the Google session cookie - this component only
 * renders when signed in, so there's nothing to paste or remember.
 */
export function AdminControls() {
  const [paused, setPaused] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [live, setLive] = useState<RunStatus | null>(null);

  useEffect(() => {
    fetch("/api/admin/schedule")
      .then((r) => r.json())
      .then((j) => setPaused(Boolean(j.paused)))
      .catch(() => setPaused(null));
  }, []);

  // Poll GitHub for a run in flight. A run takes tens of minutes, so 15s is
  // plenty; the elapsed counter ticks locally in between so the number still
  // moves every second without hammering the API.
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/admin/run-status")
        .then((r) => r.json())
        .then((j) => alive && setLive(j))
        .catch(() => {});
    load();
    const poll = setInterval(load, 15_000);
    const tick = setInterval(
      () => alive && setLive((s) => (s?.running ? { ...s, runs: s.runs.map((r) => ({ ...r, elapsedSec: r.elapsedSec + 1 })) } : s)),
      1000,
    );
    return () => {
      alive = false;
      clearInterval(poll);
      clearInterval(tick);
    };
  }, []);

  const running = live?.running ?? false;

  async function call(url: string, body: object, okMsg: string) {
    setBusy(url);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setErr(res.status === 401 ? "Session expired. Sign in again." : j.error || `Failed (${res.status})`);
      else setMsg(okMsg);
      return res.ok;
    } catch {
      setErr("Network error.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-2xl border-2 border-tkt-line bg-tkt-paper p-4">
      {/* The whole point of this strip: the page used to look identical
          whether the radar was mid-run or idle. */}
      {/* A failed run used to be completely invisible from here: the page
          looked the same whether the last run produced a ticket or died on an
          empty API balance. */}
      {!running && live?.last?.conclusion && live.last.conclusion !== "success" && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border-2 border-dashed border-berry/50 bg-berry/5 px-3 py-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-berry">
            last run {live.last.conclusion}
          </span>
          <a
            href={live.last.url}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-[11px] text-tkt-faint underline decoration-dotted hover:text-tkt-deep"
          >
            see why ↗
          </a>
          <span className="font-mono text-[9.5px] normal-case tracking-normal text-tkt-faint">
            a run that dies in the first couple of minutes is usually API credit
          </span>
        </div>
      )}

      {running && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border-2 border-dashed border-berry/50 bg-berry/5 px-3 py-2">
          <span className="prt-live-dot" aria-hidden="true" />
          <span className="font-mono text-[11px] uppercase tracking-wider text-berry">
            {live!.runs.length > 1 ? `${live!.runs.length} runs in progress` : "run in progress"}
          </span>
          {live!.runs.map((r) => (
            <a
              key={r.id}
              href={r.url}
              target="_blank"
              rel="noreferrer"
              className="font-mono text-[11px] text-tkt-faint underline decoration-dotted hover:text-tkt-deep"
            >
              {r.status === "queued" ? "queued" : mmss(r.elapsedSec)} ↗
            </a>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => call("/api/admin/trigger", {}, "Run dispatched. The ticket refreshes when it lands.")}
          disabled={busy !== null || running}
          title={running ? "A run is already going. Wait for it to finish." : undefined}
          className="rounded-full border-2 border-tkt-deep bg-berry px-4 py-1.5 font-slab text-sm text-white shadow-[0_2px_0_rgba(179,74,102,.6)] transition active:translate-y-0.5 active:shadow-none disabled:opacity-50"
        >
          {busy === "/api/admin/trigger" ? "Dispatching…" : running ? "Radar is running…" : "Run the radar now"}
        </button>

        <button
          onClick={async () => {
            const next = !paused;
            if (await call("/api/admin/schedule", { paused: next }, next ? "Schedule paused. Sun/Wed runs will skip." : "Schedule resumed.")) {
              setPaused(next);
            }
          }}
          disabled={busy !== null || paused === null}
          className="rounded-full border-2 border-tkt-line bg-white px-4 py-1.5 font-mono text-[11px] uppercase tracking-wider text-tkt-deep transition hover:bg-tkt-paper disabled:opacity-50"
        >
          {paused === null ? "…" : paused ? "Resume Sun/Wed schedule" : "Pause Sun/Wed schedule"}
        </button>
      </div>

      <p className="mt-2 font-mono text-[9.5px] text-tkt-faint">
        a run costs ~$3.50-4.00 and takes ~25 min at 68 sources · manual runs ignore the pause
      </p>
      {msg && <p className="mt-2 font-mono text-[11px] text-tkt-deep">{msg}</p>}
      {err && <p className="mt-2 font-mono text-[11px] text-berry">{err}</p>}
    </div>
  );
}
