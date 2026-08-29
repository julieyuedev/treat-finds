# The content system

How a ticket becomes posts. Written because the bottleneck stopped being *what
to film* — the radar solves that twice a week — and became everything after.

## The actual problem

`run-04-junbi.md` and `beard-papas-custom-puff.md` are good. They are also each
a short film: fourteen beats, bespoke voiceover, per-shot direction, written
from a blank page. That is four to six hours a reel, and one trip produces
exactly one post.

So the fix is not "work faster." It is three structural changes:

1. **Stop making every post a hero reel.** There is one expensive format and
   three cheap ones. Right now only the expensive one exists.
2. **Raise the yield per trip.** One trip should produce four posts, not one.
   The Beard Papa's trip had a carousel and a beauty cut sitting inside it,
   unshot, because nothing asked for them.
3. **Template the hero.** Both scripts already follow the same eight-beat
   skeleton. Naming it turns two hours of writing into twenty minutes of
   filling in.

## The skeleton

Extracted from the two scripts that worked. Every hero reel fills these slots.

| # | Beat | Runs | What it does |
|---|---|---|---|
| 1 | **Ticket** | 0:00–0:03 | Printer, the slip. Cold open, brand signature, no words. |
| 2 | **Problem** | 0:03–0:08 | What the ticket sent you for, stated flat. Hook text on screen. |
| 3 | **Travel** | 0:08–0:13 | The approach. Footage with nothing to say — so this is where voiceover goes. |
| 4 | **Turn** | 0:13–0:20 | The thing that is not what you expected. Discontinued item, a stranger's kindness, a pairing that shouldn't work. |
| 5 | **The hold** | 0:20–0:34 | The build, the stir, the cream. One take. Music only. Longest shot in the reel. |
| 6 | **Payoff** | 0:34–0:45 | Hero object, slow turn. Bite or sip. |
| 7 | **Verdict** | 0:45–0:48 | Unscripted, one sentence, specific. |
| 8 | **Stamp** | 0:48–0:51 | Brand close. |

Beat 4 is the one that decides whether the reel is worth making. If a trip has
no turn, it is not a hero reel — it is a beauty cut, and that is fine.

## The format ladder

Four formats, sorted by what they cost. The mistake was owning only the first.

| Format | Build | Cadence | Feeds | Comes from |
|---|---|---|---|---|
| **Hero reel** — cinematic, 40–55s, full skeleton | 3–4h | 1/wk | the reason people follow | its own trip |
| **Beauty cut** — 12–18s, no voiceover, music + one text line + stamp | 25min | 1–2/wk | reach | leftover coverage from the same trip |
| **Carousel** — 6–8 slides, frames pulled from footage + text | 30min | 1/wk | saves, and saves are the metric that compounds | same trip, zero new shooting |
| **Talking head** — 30–45s, at home, phone is fine | 40min | 1/wk | the dev angle, and a face | no trip at all |

Three of the four need no additional filming. That is the whole point.

## Pillar × format

Pillars are from `src/lib/slots.ts` — the lens, not the item.

| | Hero reel | Beauty cut | Carousel | Talking head |
|---|---|---|---|---|
| **Skill** 🔪 | ✅ the build is the hold | ✅ cross-section | ✅ layers, slide per step | — |
| **Mindset** 🧠 | weak — no turn | — | ok | ✅ **best home** |
| **Lifestyle** 🧺 | ✅ low-key version | ✅ | — | ✅ |
| **Passions** 🔥 | ✅ lore over travel | — | ✅ **best home** — text-heavy | ✅ |

Two things fall out of this table:

- **Mindset and Passions were starving** because neither fits the only format
  that existed. Passions is a carousel pillar; a 600-year Ottoman confection is
  eight slides, not a 50-second reel.
- **Skill is the only pillar that fills every column.** When a week is thin,
  shoot Skill — it yields the most posts per trip.

## The dev angle

The Junbi script already got this right and the rule should not be relaxed:
the dev line goes over the travel beat, said flat, no pause after. *"The moment
it sounds like a lesson it stops being a food reel."*

So dev is a garnish in hero reels — one line, over footage that has nothing
else to do. It gets to be the subject only in talking heads, roughly every
other week. That is where "I built an app that picks my snacks" can actually
breathe, and where lifestyle/food/dev blends without any of the three losing.

## Standing coverage list

Shoot these on **every** trip regardless of the story. Roughly fifteen minutes
in the store. This is what makes one trip into four posts, and it is what makes
the story revisable — the Beard Papa's cut changed the moment the build footage
existed, and that only worked because the footage was there.

| Shot | Hold | Feeds |
|---|---|---|
| Ticket, printer running *(at home, before you leave)* | 5s | reel 1 |
| Storefront sign, straight on | 5s | reel 3, carousel slide 1 |
| Walking in, door | 5s | reel 3 |
| Interior wide | 5s | reel 4 |
| The case or menu, scanning | 8s | reel 4 |
| **The build / the pour / the stir — one take** | 20s+ | reel 5, carousel |
| Hero object, slow turn, clean surface — **3 angles** | 8s each | reel 6, beauty cut, static |
| Cross-section or bite, cream visible | 8s | Skill pillar, carousel |
| Verdict to camera | 15s | reel 7 |
| Walking out holding it | 5s | Lifestyle, beauty cut |
| Room tone, nobody talking | 10s | audio bed for every cut |

**Everything except the verdict is on the wide lens at arm's length or closer.**
The Pocket 4 shoots all of it. Lock exposure before the hold shot; a mid-shot
exposure shift is the one thing that will make you refilm.

## The rules

These are yours, pulled out of the two scripts. They are here so a draft can be
written in your voice without you having to fix it afterward.

**Shooting**
- The hold shot is one take. Cutting inside it kills the shot.
- Never speed-ramp a build. The time it took is the thing being shown.
- Friction stays in — sold out, staff checking the back, the wrong item.

**Voiceover**
- Goes over footage that has nothing to say. Never over the hero shot.
- The turn line is said completely flat. The footage supplies the feeling; any
  you add on top competes with it.
- Never narrate the process.
- The verdict is unscripted and specific about the fighty part — the thing
  nobody else can tell them.

**Text and caption**
- A number goes on screen, not in the voiceover.
- The hook does not hint at the turn.
- Caption line one adds an angle. It never restates the reel.
- One CTA, never two. Ask for a comment — comments are the strong metric
  (12 on 1,701 views on the Krispy Kreme reel), and naming a place is an easy
  reply that doubles as source research.

**Honesty**
- Never promise what the ranker wrote and nothing verified. If the ticket and
  the store disagree, the mismatch is the story.
- Permission to film is not permission to tag. Ask separately.

## The week

The radar drops Sunday and Wednesday. The week hangs off those.

| Day | Who | ~Time | What |
|---|---|---|---|
| **Sun** | ticket lands | 15min | Pick the week's hero off the ticket. Claude drafts three story options; you pick one. |
| **Mon** | Claude | — | Shoot script: story, pillar, format, shot list, voiceover, caption, stamp. |
| **Tue** | you | 60min | The trip. Hero beats + the full standing coverage list. |
| **Tue pm** | you | 5min | `python3 tools/proxies.py ./raw --out ./proxy`, upload `proxy/`. |
| **Wed** | Claude | — | Watch the proxies, write the EDL, hand it back. |
| **Wed pm** | you | 25min | `python3 tools/assemble.py edl.json --raw ./raw --out ./out`, finish in CapCut. |
| **Thu** | — | — | **Hero reel posts.** |
| **Thu pm** | Claude + you | 30min | Carousel from the same footage. Claude writes slides, you build it. |
| **Fri** | — | — | **Carousel posts.** |
| **Sat** | you | 40min | Talking head at home, or the beauty cut from leftovers. |
| **Sun** | — | — | **Third post.** Next ticket lands. |

**Ramp, honestly.** Weeks 1–2, run two posts (hero + beauty cut) and prove the
loop end to end. Add the carousel in week 3, the talking head in week 5. A
four-post week built on a loop that has never completed once is how this stalls
again.

## The pipeline

```
ticket (Digest)
  -> Claude: 3 story options            you pick
  -> Claude: scripts/run-NN-*.md        the shoot script
  -> you: shoot                         hero beats + standing coverage
  -> you: tools/proxies.py              4K -> ~1% proxies + contact sheets
  -> Claude: edl.json                   in/out per beat, VO, text, caption
  -> you: tools/assemble.py             trimmed clips + roughcut + captions.srt
  -> you: CapCut                        music, stamp, text cards, post
```

Claude does the parts that are judgement over a blank page or tedium over
footage. You do the parts that need a body in a store and taste at the end.

**What Claude cannot do**, so it does not get promised:

- **Hear.** Frames are readable, audio is not. Mark flubbed takes in the shoot
  log yourself — the `Beat` column is there for exactly that.
- **Post.** No account access. The upload is always yours.
- **Judge whether it is good.** Ranking taste is judged by outcome, same as
  `README.md` says about the digest. Claude drafts; the numbers decide.

See `tools/assemble.py` and `tools/proxies.py` for the tooling, and
`scripts/_template.md` for the shoot-script shape.
