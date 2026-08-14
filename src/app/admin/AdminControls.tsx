"use client";

import { useEffect, useState } from "react";

const KEY = "treat-radar-admin-secret";

/**
 * Backstage controls: run the radar on demand, pause or resume the Sun/Wed
 * schedule. Both actions need the admin secret (a run costs real dollars,
 * a pause silences the radar). Google sign-in replaces the secret box once
 * the OAuth client exists.
 */
export function AdminControls() {
  const [secret, setSecret] = useState("");
  const [paused, setPaused] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setSecret(window.localStorage.getItem(KEY) ?? "");
    fetch("/api/admin/schedule")
      .then((r) => r.json())
      .then((j) => setPaused(Boolean(j.paused)))
      .catch(() => setPaused(null));
  }, []);

  function saveSecret(v: string) {
    setSecret(v);
    window.localStorage.setItem(KEY, v);
  }

  async function call(url: string, body: object, okMsg: string) {
    setBusy(url);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
        body: JSON.stringify(body),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setErr(res.status === 401 ? "Wrong or missing admin secret." : j.error || `Failed (${res.status})`);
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
      <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-tkt-deep">Admin secret (fallback)</label>
      <input
        type="password"
        value={secret}
        onChange={(e) => saveSecret(e.target.value)}
        placeholder="optional while signed in — fallback only"
        className="mt-1 w-full rounded-lg border-2 border-tkt-line/70 bg-white px-3 py-1.5 font-mono text-sm text-tkt-deep"
      />

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          onClick={async () => {
            if (await call("/api/admin/trigger", {}, "Run dispatched — the ticket refreshes in ~12 minutes.")) {
              /* noop */
            }
          }}
          disabled={busy !== null}
          className="rounded-full border-2 border-tkt-deep bg-berry px-4 py-1.5 font-slab text-sm text-white shadow-[0_2px_0_rgba(179,74,102,.6)] transition active:translate-y-0.5 active:shadow-none disabled:opacity-50"
        >
          {busy === "/api/admin/trigger" ? "Dispatching…" : "Run the radar now"}
        </button>

        <button
          onClick={async () => {
            const next = !paused;
            if (await call("/api/admin/schedule", { paused: next }, next ? "Schedule paused — Sun/Wed runs will skip." : "Schedule resumed.")) {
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
        a run costs ~$0.40–0.85 and takes ~12 min · manual runs ignore the pause
      </p>
      {msg && <p className="mt-2 font-mono text-[11px] text-mint-700 text-tkt-deep">{msg}</p>}
      {err && <p className="mt-2 font-mono text-[11px] text-berry">{err}</p>}
    </div>
  );
}
