// Discord webhook helper. The webhook URL is a single env var; the channel is
// implicit in the URL. Posts to Discord's standard webhook endpoint.
// https://discord.com/developers/docs/resources/webhook#execute-webhook
import { slotMeta } from "./slots";
import type { Candidate, ConsensusCluster, DigestStats } from "./types";

export type DigestForDiscord = {
  id: string;
  runDate: Date;
  summary: string;
  candidates: Candidate[];
  consensus: ConsensusCluster[];
  stats: DigestStats | null;
};

function fieldFor(c: Candidate) {
  const m = slotMeta(c.slot);
  const tags = [
    c.is_new ? "🆕 new" : null,
    c.is_seasonal ? "🍂 seasonal" : null,
    (c.consensus_count ?? 0) >= 2 ? `🔥 ${c.consensus_count}×` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const src = c.sources?.length ? ` — _${c.sources.slice(0, 3).join(", ")}_` : "";
  // `why` is the ranker's rationale. It was being generated and stored but never
  // shown, which made the digest hard to argue with. Julie decides what to film
  // from this card, so the reasoning belongs on it.
  const why = c.why ? `_${c.why}_` : "";
  const value = [`**${c.hook}**`, c.storyline, why, [tags, src].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join("\n")
    .slice(0, 1024);
  return { name: `${m.emoji} ${m.label} · ${c.name}`.slice(0, 256), value, inline: false };
}

export async function sendDiscordDigest(
  webhookUrl: string,
  appBaseUrl: string,
  digest: DigestForDiscord,
): Promise<void> {
  const consensusLine =
    digest.consensus.length > 0
      ? "\n\n**Everyone's pushing:** " +
        digest.consensus
          .slice(0, 4)
          .map((c) => `${c.theme} (${c.count}×)`)
          .join(" · ")
      : "";

  // Discord caps embeds at 25 fields; keep the top candidates.
  const fields = digest.candidates.slice(0, 10).map(fieldFor);

  const dateStr = digest.runDate.toISOString().slice(0, 10);
  const embed = {
    title: `🧁 Treats Radar — ${dateStr}`,
    description: (digest.summary + consensusLine).slice(0, 4000),
    url: `${appBaseUrl}/`,
    color: 0xec4899,
    fields,
    timestamp: digest.runDate.toISOString(),
  };

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ embeds: [embed] }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Discord digest POST failed: ${res.status} ${body.slice(0, 200)}`);
  }
}
