// Shapes of the JSON columns on Digest. Kept loose (Prisma stores them as Json)
// but typed here so the dashboard + discord helper agree.
import type { Slot } from "./slots";

export type Candidate = {
  name: string;
  slot: Slot;
  hook: string;
  storyline: string;
  sources: string[];
  is_new?: boolean;
  is_seasonal?: boolean;
  is_limited?: boolean;
  consensus_count?: number;
  emphasis?: number;
  image_url?: string;
  permalink?: string;
  why?: string;
  // 1-3: how strange the item is. Drives the card's star rating.
  weirdness?: number;
  // The one-line card body: 4-12 clipped words stating the weird fact.
  blurb?: string;
  // A dry aside about the item, present only when there is genuinely
  // something to say. The blurb stays factual; the fun lives here.
  quote?: string;
  // How far Julie has to travel for this find. Drives the ticket's grouping,
  // with wildcard leading because it is the only lane a stranger can read.
  lane?: "aisle" | "nearby" | "domain" | "downtown" | "wildcard";
  // The one find chosen on interest alone, with legibility, venue type and
  // traction switched off. At most one per ticket.
  house_pick?: boolean;
};

export type ConsensusCluster = {
  theme: string;
  items?: string[];
  sources: string[];
  count: number;
};

export type DigestStats = {
  newCount: number;
  seasonalCount: number;
  consensusCount: number;
  sourcesRun: number;
  // items dropped by the grounding guard (suspected hallucinations)
  droppedCount?: number;
  // API spend for the run, in dollars — the receipt's TOTAL line
  costUsd?: number;
};
