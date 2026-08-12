"use client";

import { useState } from "react";

/**
 * The card's art well.
 *
 * Instagram CDN URLs are signed and expire, so a candidate that had a working
 * photo when the digest ran can render a broken-image icon days later. Falling
 * back to the tinted emoji well on error keeps the deck intact instead of
 * showing a torn-paper glyph.
 */
export function CardArt({ src, emoji, tint }: { src?: string; emoji: string; tint: string }) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;

  return (
    <div
      className="grid h-32 place-items-center overflow-hidden text-5xl sm:h-36"
      style={{
        background: showImage
          ? tint
          : `${tint} repeating-linear-gradient(45deg, rgba(255,255,255,.55) 0 9px, transparent 9px 18px)`,
      }}
      aria-hidden="true"
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-32 w-full object-cover sm:h-36"
        />
      ) : (
        <span>{emoji}</span>
      )}
    </div>
  );
}
