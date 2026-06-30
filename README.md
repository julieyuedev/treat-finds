# Treat Radar

Inbound cute-spot discovery engine for **@treatswithjellie** content. The inverse
of swirl-series-automation: that reconciles what Julie *posted*; this finds what
she should *feature*. Cuisine- and category-agnostic (recalibrated 2026-06-30):
target = small / independent / genuinely cute / good, with a HOOK (viral, new, or
"always wanted to try"). Watches local ATX independents (Cedar Park / Lakeline /
Leander), pop-ups & market vendors, a few cute chains, and grocery for high-reach
viral finds; builds a structured "what's out there" tree, flags cross-source
consensus, and pushes ranked, hook-ready candidates — mapped to the G/A/I slots —
to a dashboard and Discord.

## Architecture (mirrors market-insights)

```
GitHub Actions cron (2x/week — Sun + Wed)
  -> runner/runner.py
       - GET /api/sources                 (app = source of truth)
       - per source: adapter fetch -> Haiku extract -> POST /api/items/upsert
       - Google Places discovery -> POST /api/sources/discover (disabled candidates)
       - Sonnet build_digest (rank into G/A/I + consensus)
       - POST /api/digests/ingest         (enqueues a Discord Notification)
Vercel cron (30 min later)
  -> GET /api/notify/dispatch             (drains Notification -> Discord webhook)
Dashboard: treats.julzcreations.com       (Next.js, reads latest Digest)
```

- **App**: Next.js 14 + Prisma + Neon Postgres on Vercel.
- **Runner**: Python on GitHub Actions (the Anthropic cloud env can't egress to
  IG/Google — same reason swirl-series runs on GHA).
- **Models**: Haiku extracts items per source; Sonnet ranks. Bump `build_digest`
  to Opus only if quality demands it (~3x cost).

## Data model

- **Source** — a monitored channel (`website` | `ig_business` | `grocery_aggregator` | `place`).
- **Item** — a product observed at a source; its history makes "new"/"trending" real.
- **Digest** — one run's ranked candidates + consensus, keyed by Chicago date.
- **Notification** — per-digest Discord delivery, drained by the Vercel cron.

## Sources (G/A/I = content angle, not cuisine)

- **Income** — the core: local ATX independents (Cedar Park / Lakeline / Leander) —
  Choo Sando, Whipped, Drip Society, Juju's Table, Junbi, Onue, Saltery, OMG Squee,
  Dame Otro, Cookie Wookie, Casa Costa (IG/website).
- **Growth** — high-reach viral finds: grocery (HEB, Costco) + cute chains (Tous les
  Jours, 85°C, Mochinut, Beard Papa).
- **Authority** — derived: cross-source consensus / buzz = ready-made rankings.

Edit the source list in `prisma/seed.ts` (or in the DB / dashboard). Entries
flagged `enabled: false` need a confirmed @handle/URL first — see the `note`. The
runner skips disabled sources, so an unconfirmed handle can't break a run.

## Run cost

Haiku extraction + Sonnet ranking, 2x/week ≈ **$2–3/mo** (≈ $5/mo if `build_digest`
uses Opus). Google Places + IG Graph are free at this volume. Tracked centrally
in JulzOps via the Anthropic Cost API.

## Correctness / eval

Split into two kinds, evaluated differently:

- **Grounded facts (objectively checkable).** `runner/grounding.py` is the v1
  correctness floor: a deterministic guard (no LLM, no cost) that drops any
  extracted item whose name isn't supported by the source's raw text — catching
  the worst failure, a hallucinated treat that isn't really at the store. Drops
  are logged to `Digest.rawJson.groundingDrops` and counted in `stats.droppedCount`.
  The *new / seasonal / trending* flags are correct-by-construction (computed
  from `Item` history, not LLM-judged).
- **Taste (ranking + hooks).** Not right/wrong — judged by outcome (did a
  candidate become a reel and perform). A dedicated content tracker is planned
  to close this loop; do NOT couple it to swirl-series' Notion tracker.

Planned later (once prompts/models stabilize): a golden fixture set of frozen
source payloads → expected extractions, run in CI to catch model/prompt drift.

## Secrets / provisioning checklist

| Secret | Where | Notes |
|---|---|---|
| `DATABASE_URL`, `DIRECT_URL` | Vercel + `.env.local` | New Neon project `treat-radar` (pooled + direct). |
| `RUNNER_SECRET` | GHA + Vercel | Long random string; shared runner↔app bearer. |
| `APP_URL` | GHA | `https://treats.julzcreations.com`. |
| `APP_BASE_URL` | Vercel | Same; used in Discord embed links. |
| `ANTHROPIC_API_KEY` | GHA | |
| `IG_TOKEN`, `IG_USER_ID` | GHA | Reuse the swirl-series long-lived token + IG business user id. |
| `GOOGLE_PLACES_KEY` | GHA | Places API enabled; free tier is plenty here. |
| `DISCORD_WEBHOOK_URL` | Vercel | Jellieglass server → channel → Integrations → Webhooks. |
| `JULZOPS_INGEST_URL`, `JULZOPS_INGEST_SECRET` | GHA | Optional; no-op if blank. |

Places coordinates (Lakeline Mall) are set inline in `.github/workflows/runner.yml`.

## Local testing

```bash
npm install
cp .env.example .env.local           # fill in DATABASE_URL/DIRECT_URL at minimum
npm run db:deploy                     # apply schema to Neon
npm run db:seed                       # load Julie's source list
npm run dev                           # dashboard at localhost:3000

# Dry-run the pipeline against the local app (prints the digest, writes nothing):
cd runner && pip install -r requirements.txt
APP_URL=http://localhost:3000 RUNNER_SECRET=... ANTHROPIC_API_KEY=... \
IG_TOKEN=... IG_USER_ID=... GOOGLE_PLACES_KEY=... DRY_RUN=1 python runner.py
```

Trigger a real run from the Actions tab (workflow_dispatch, `dry_run=0`).
