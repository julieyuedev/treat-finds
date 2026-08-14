"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Gold scratch-off foil over the digest's secret treat. A canvas paints the
 * foil (gradient bands, sparkles, "secret treat" label); dragging a finger or
 * mouse erases it, and past ~45% scratched the rest fades out. Revealed state
 * is remembered per browser per digest, so the foil comes back with the next
 * order, not on every reload.
 */
export function ScratchCover({ storageKey }: { storageKey: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [gone, setGone] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (window.localStorage.getItem(storageKey) === "1") {
      setGone(true);
      return;
    }
    const canvas = ref.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    const w = rect.width;
    const h = rect.height;

    // Foil: diagonal gold bands with a soft sheen, then sparkles and a label.
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#f3cf6b");
    g.addColorStop(0.25, "#e8b23c");
    g.addColorStop(0.5, "#fbe9a8");
    g.addColorStop(0.75, "#e2a92f");
    g.addColorStop(1, "#f3cf6b");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
    for (let i = 0; i < 24; i++) {
      // Deterministic-ish scatter; exact placement doesn't matter.
      const x = ((i * 83) % 97) / 97 * w;
      const y = ((i * 47) % 89) / 89 * h;
      ctx.beginPath();
      ctx.arc(x, y, i % 3 === 0 ? 1.6 : 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#7a5c14";
    ctx.textAlign = "center";
    ctx.font = "700 11px monospace";
    ctx.fillText("✦ SECRET TREAT ✦", w / 2, h / 2 - 4);
    ctx.font = "9px monospace";
    ctx.fillText("scratch to reveal", w / 2, h / 2 + 10);

    let scratching = false;
    let strokes = 0;
    let done = false;

    function erase(e: PointerEvent) {
      if (!ctx || done) return;
      const r = canvas!.getBoundingClientRect();
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.arc(e.clientX - r.left, e.clientY - r.top, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
      strokes += 1;
      if (strokes % 10 === 0) checkCleared();
    }

    function checkCleared() {
      if (!ctx || done) return;
      const img = ctx.getImageData(0, 0, canvas!.width, canvas!.height).data;
      let clear = 0;
      let total = 0;
      for (let i = 3; i < img.length; i += 4 * 16) {
        total += 1;
        if (img[i] === 0) clear += 1;
      }
      if (total > 0 && clear / total > 0.45) {
        done = true;
        setFading(true);
        window.localStorage.setItem(storageKey, "1");
        window.setTimeout(() => setGone(true), 480);
      }
    }

    const down = (e: PointerEvent) => {
      scratching = true;
      canvas.setPointerCapture(e.pointerId);
      erase(e);
    };
    const move = (e: PointerEvent) => {
      if (scratching) erase(e);
    };
    const up = () => {
      scratching = false;
      checkCleared();
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, [storageKey]);

  if (gone) return null;
  return <canvas ref={ref} className={`tkt-foil ${fading ? "tkt-foil--fading" : ""}`} aria-label="Secret treat — scratch to reveal" />;
}
