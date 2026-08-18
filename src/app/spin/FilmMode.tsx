"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Film mode. Double-tapping the header strips the page down to the machine
 * on its cloth: no title, no back link, no work-in-progress stamp. The
 * choice sticks in localStorage so a shoot survives reloads, and a small
 * invisible hotspot in the top-left corner brings the chrome back.
 *
 * Double taps are timed by hand rather than using dblclick, which is
 * unreliable on touch screens.
 */
export function FilmMode({ children }: { children: React.ReactNode }) {
  const [film, setFilm] = useState(false);
  const tap = useRef(0);

  useEffect(() => {
    if (window.localStorage.getItem("prt-film") === "1") setFilm(true);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("film", film);
    return () => document.body.classList.remove("film");
  }, [film]);

  function onTap() {
    const now = Date.now();
    if (now - tap.current < 320) {
      tap.current = 0;
      setFilm((f) => {
        window.localStorage.setItem("prt-film", f ? "0" : "1");
        return !f;
      });
      return;
    }
    tap.current = now;
  }

  return (
    <>
      <div data-chrome onPointerDown={onTap}>
        {children}
      </div>
      {film && (
        <button
          onClick={onTap}
          aria-label="Show the page chrome"
          className="fixed left-0 top-0 z-[70] h-14 w-14 opacity-0"
        />
      )}
    </>
  );
}
