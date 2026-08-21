# Competitive landscape — "personalized places near me"

Written 2026-08-21, in answer to: *is there already an AI that offers a
personalized list of places near you, both when you travel and at home?*

**Short answer: yes, many, including Google.** The generic version of that idea
is one of the most contested consumer categories of 2026. What is *not* taken is
the axis Treat Radar already computes — freshness and hook — and the creator
trust layer. Read this before pointing the roadmap at a consumer recommender.

## First, what this repo is today

Treat Radar is not currently the product in the question. It is a **single-tenant,
creator-facing sourcing engine**: ~25 seeded ATX sources, one `Digest` per run
keyed by Chicago date, pushed to Discord and one dashboard. `schema.prisma` has
`Source` / `Item` / `Digest` / `Notification` — no `User`, no per-user prefs, no
lat/lng on any row. `src/auth.ts` pins exactly one Google account. Nothing about
the current build is multi-user or geo-queryable.

Turning it into a consumer recommender is not a feature; it is a different
product sharing a pipeline.

## The field, by tier

### 1. Platform incumbents — the real threat
- **Google Maps "Ask Maps"** (Gemini, launched Mar 12 2026, US + India, Android +
  iOS). Conversational, multi-condition, time-of-day aware. Personalizes off your
  Maps history, saved places, your lists, and location-relevant Search activity.
  ~300M places, 500M+ reviews. Free, pre-installed, already holds your location
  history. Later 2026 additions cover restaurants, food orders, hotels, events.
- **DoorDash "Zesty"** — conversational restaurant discovery, piloting SF + NY,
  aggregating DoorDash order data, Google Maps and TikTok.

You cannot out-index these. Any pitch that reduces to "ask it what's good near
me" loses to a tab the user already has open.

### 2. Taste-graph consumer apps — the direct competitors
- **Beli** — the category leader for "your ranked list, your taste profile,
  match scores with friends, works in a new city." NYC, founded 2021, ~$6.2M
  raised (G9 Ventures, Goodwater), ~45 employees as of May 2026. Genuinely
  strong Gen Z social loop.
- **Zest Maps** — public launch May 2026. Optionally links a debit/credit card
  so your *actual* dining history builds the map automatically, then blends
  TikTok / Instagram / Reddit / reviews. ~$1.8M pre-seed (776 / Alexis Ohanian,
  Kindred Ventures). This is the closest thing to "personalized list of places,
  anywhere in the world" that exists.
- **Umamii** — craving-based recs plus following food lovers, creators, chefs
  and trusted locals.

### 3. Travel-side planners
Mindtrip, Layla (acquired by Expedia, July 2026), Wanderlog. Itinerary-shaped —
strong for a trip, weak for "I live here, what's new this week."

### 4. Social-video-to-map savers
Plotline, Rhyme (ex-Roamy), Stashed, DocentPro. They extract places out of
TikToks / Reels / YouTube onto your map. These solve **capture**, not
**discovery** — and they are the tools Julie's own audience already uses on her
reels.

### 5. Hidden-gem niche
Spot, Seekive, DO AI, Urbem, Drifter. Small, mostly LLM-over-reviews wrappers.
Urbem markets "no tourist traps, scored for authenticity." Drifter's stated
premise is that algorithmic recs flatten discovery and drown out hidden gems —
which is, notably, the same complaint that motivates Treat Radar.

## Where Treat Radar is actually differentiated

1. **Freshness, computed not scraped.** Every competitor ranks *places*. Treat
   Radar tracks *items* over time, so the new / seasonal / trending flags are
   correct-by-construction from `Item` history rather than LLM-judged. Beli,
   Zest and Google can all tell you a bakery is good; none of them can tell you
   it dropped a new item on Tuesday. This is the rarest asset in the repo.
2. **The hook axis.** Viral / new / always-wanted-to-try is a *content-worthiness*
   score, not a quality score. Nobody else computes it, because nobody else was
   built for a creator.
3. **Supply-side depth over a tiny geography.** Cedar Park / Lakeline / Leander
   independents, pop-ups, market vendors. Google's coverage of a Saturday-market
   vendor is bad. Real gap — but it does not scale on its own.
4. **A grounding floor.** `runner/grounding.py` drops extractions the source text
   doesn't support. Most of this field hallucinates freely. It is only a moat if
   it is made visible to users.
5. **The creator trust layer.** Beli grows on friends; Umamii explicitly sells
   "follow creators and trusted locals." A single-creator taste graph — *where
   would Jellie send me* — is the one thing Google structurally cannot copy,
   because it is a person, not an index.

## Recommended positioning, ranked

1. **A freshness feed, not a recommender.** "What's new and worth the drive at
   the cute independents near you, this week." Competes on recency + hook, which
   the pipeline already produces, and avoids the taste-graph arms race entirely.
2. **Jellie's map.** Ship the creator's taste *as* the product — a followable,
   filterable list of Julie-vetted spots, with the reel attached. Converts
   audience into moat. Cheapest path from the current build.
3. **Personalization last**, and only on signals the incumbents lack: which
   treats a user actually went for, which reels they saved. Do not ship a
   generic "places near you" list — that fight is lost before it starts.

## What building option 1 or 2 would actually require

- `User` model + session beyond the single pinned account in `src/auth.ts`.
- lat/lng (or a `Place` entity) on sources, plus a geo query — none exists today.
- Source coverage far beyond ~25 hand-seeded ATX entries; the Google Places
  discovery path in `runner.py` is the seed of this but writes disabled candidates.
- A public read surface; today's dashboard is Backstage, gated to one email.

## Sources

- https://blog.google/products-and-platforms/products/maps/ask-maps-immersive-navigation/
- https://www.techcrunch.com/2026/03/12/google-maps-is-getting-an-ai-ask-maps-feature-and-upgraded-immersive-navigation/
- https://www.nrn.com/restaurant-technology/doordash-pilots-zesty-an-ai-powered-app-for-personalized-restaurant-recommendations
- https://www.prnewswire.com/news-releases/zest-maps-launches-ai-app-that-captures-your-personal-taste-to-find-the-perfect-restaurant-302763214.html
- https://techcrunch.com/2026/06/10/zest-launches-a-restaurant-discovery-app-powered-by-where-people-actually-eat/
- https://beliapp.com/ and https://en.wikipedia.org/wiki/Beli_(app)
- https://www.umamii.ai/
- https://mindtrip.ai/ , https://layla.ai/
- https://getplotline.app/blog/best-apps-save-locations-tiktok-instagram
- https://www.seekive.com/ , https://www.urbemapp.com/
- https://www.phocuswire.com/interviews/technology/drifter-ai-discovery-gap-visibility-platform-destinations
