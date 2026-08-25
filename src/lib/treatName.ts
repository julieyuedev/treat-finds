/**
 * One definition of "these two names are the same treat".
 *
 * Ticket candidates carry a display name the ranker wrote, and Item rows carry
 * the name the extractor read off a source. They frequently disagree: the
 * ticket says "Junbi x Peanuts Chocolate Hazelnut Matcha" while the stored item
 * is "Junbi x Peanuts Chocolate Hazelnut Series". /api/items/produced already
 * handled that with a fuzzy fallback, but it recorded producedAt against the
 * *matched row's* name while the ticket and the printer both looked up the
 * *candidate's* name. The two never agreed, so every fuzzy-matched cross-off
 * was invisible on both pages and the item could never be retired.
 *
 * The matcher lives here so the write path and both read paths cannot drift
 * apart again. If you change the threshold or the tokenizer, every caller moves
 * with you.
 */

/** The project's normalized-name form: lowercase, single-spaced. */
export const norm = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean).join(" ");

/** Words too short to carry meaning in a Jaccard comparison. */
const significant = (normalized: string) => new Set(normalized.split(" ").filter((w) => w.length > 2));

/**
 * Lowest overlap that still counts as the same treat. Tuned against real
 * mismatches: "...hazelnut matcha" vs "...hazelnut series" scores 0.67, and
 * "h-e-b sour apple sherbet..." vs "h-e-b creamy creations sour apple..."
 * scores 0.70. Raising this past ~0.6 would start missing real matches.
 */
export const MATCH_THRESHOLD = 0.34;

export type NamedRow = { name: string; normalizedName: string };

/**
 * Closest row to `target` by Jaccard overlap of significant words, or null if
 * nothing clears the threshold. Jaccard rather than raw shared-word count so a
 * long name cannot win purely by having more words in it.
 */
export function bestMatch<T extends NamedRow>(target: string, rows: T[]): T | null {
  const wanted = significant(norm(target));
  if (wanted.size === 0) return null;
  let best: { row: T; score: number } | null = null;
  for (const row of rows) {
    const got = significant(row.normalizedName);
    if (got.size === 0) continue;
    let shared = 0;
    for (const w of wanted) if (got.has(w)) shared++;
    const score = shared / (wanted.size + got.size - shared);
    if (score > (best?.score ?? 0)) best = { row, score };
  }
  return best && best.score >= MATCH_THRESHOLD ? best.row : null;
}

/**
 * Which of these display names should read as produced.
 *
 * Keyed on the display name the caller passed in, so a page can ask
 * `produced.has(candidate.name)` without normalizing anything itself. Exact
 * match first, then the same fuzzy fallback the write path uses.
 */
export function resolveProduced(displayNames: string[], producedRows: NamedRow[]): Set<string> {
  const exact = new Set(producedRows.map((r) => r.normalizedName));
  const out = new Set<string>();
  for (const display of displayNames) {
    if (exact.has(norm(display)) || bestMatch(display, producedRows)) out.add(display);
  }
  return out;
}
