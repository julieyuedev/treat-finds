"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The card's art well.
 *
 * Instagram CDN URLs are signed and expire, so a candidate that had a working
 * photo when the digest ran renders a broken-image glyph days later.
 *
 * onError alone is not enough: the image is server-rendered, so it often fails
 * BEFORE React hydrates and attaches the handler, and the error event is lost.
 * The ref check on mount catches those — a decoded image always reports a
 * non-zero naturalWidth, so complete-but-zero-width means it failed.
 */
export function CardArt({ src, emoji, tint }: { src?: string; emoji: string; tint: string }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, [src]);

  const showImage = Boolean(src) && !failed;

  return (
    <div
      className="grid h-40 place-items-center overflow-hidden text-6xl sm:h-44"
      style={{
        background: showImage
          ? tint
          : `${tint} repeating-linear-gradient(45deg, rgba(255,255,255,.5) 0 10px, transparent 10px 20px)`,
      }}
      aria-hidden="true"
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={ref}
          src={src}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-40 w-full object-cover sm:h-44"
        />
      ) : (
        <span>{emoji}</span>
      )}
    </div>
  );
}
