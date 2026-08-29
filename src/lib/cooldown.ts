/**
 * One definition of the venue cooldown.
 *
 * A venue sits out for a while after Julie films there, so the ticket sends her
 * somewhere new rather than back to the same counter. The rule lived in two
 * places: the window was in the sources route and the exempt filter was in
 * runner.py, which meant changing one silently disagreed with the other and
 * nothing surfaced the result to the admin page at all.
 *
 * The API computes it here and both the runner and Backstage consume the
 * answer, so there is one window, one exemption rule, and one list.
 */

/**
 * How long a venue sits out after she films there.
 *
 * Was 30. At 30 days, twelve venues were benched at once out of a source list
 * that only yields a handful of good local finds a week, so the ranker was
 * picking around most of the places worth filming. A week is long enough that
 * consecutive episodes do not repeat a venue, and short enough that a good
 * bakery comes back into rotation within the month.
 */
export const COOLDOWN_DAYS = 7;

/**
 * How far back the "don't repeat a theme" rule looks.
 *
 * Deliberately longer than the cooldown. The two rules share one query but not
 * one window: a venue should come back into rotation quickly, while a theme she
 * has already made a reel about stays stale for much longer. Shortening the
 * cooldown to a week silently cut this to a week too, until they were split.
 */
export const THEME_FATIGUE_DAYS = 30;

/** Start of the theme-fatigue window, which is the wider of the two. */
export function producedSince(now: Date = new Date()): Date {
  return new Date(now.getTime() - THEME_FATIGUE_DAYS * 24 * 60 * 60 * 1000);
}

/** Start of the cooldown window. Anything filmed at or after this counts. */
export function cooldownSince(now: Date = new Date()): Date {
  return new Date(now.getTime() - COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
}

export type ProducedRow = {
  venue: string | null;
  producedAt: Date | null;
  cooldownExempt: boolean;
};

export type Benched = {
  venue: string;
  /** When it comes off cooldown, i.e. the most recent filming plus the window. */
  until: Date;
};

/**
 * Venues currently benched, with the date each one frees up.
 *
 * Returns the release date rather than a bare set so Backstage can say *when*
 * something comes back. A venue filmed twice inside the window is held until
 * the later of the two, which is why this takes a max rather than a first-wins.
 *
 * Exempt venues are dropped entirely: that flag exists so grocery and big-box
 * sources, which restock constantly, are not benched for a month over one
 * cereal.
 */
export function benchedVenues(produced: ProducedRow[], now: Date = new Date()): Benched[] {
  const since = cooldownSince(now);
  const latest = new Map<string, Date>();

  for (const row of produced) {
    if (row.cooldownExempt) continue;
    if (!row.venue || !row.producedAt) continue;
    if (row.producedAt < since) continue;
    const current = latest.get(row.venue);
    if (!current || row.producedAt > current) latest.set(row.venue, row.producedAt);
  }

  return [...latest.entries()]
    .map(([venue, filmedAt]) => ({
      venue,
      until: new Date(filmedAt.getTime() + COOLDOWN_DAYS * 24 * 60 * 60 * 1000),
    }))
    .sort((a, b) => a.venue.localeCompare(b.venue));
}
