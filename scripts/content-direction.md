# Content direction — where the dev half actually goes

Written 2026-09-07, after a read of the three shoot scripts and the pillar
rework in `src/lib/slots.ts`. This is a direction note, not a shoot plan.

## The diagnosis

"AI picks my treats" is not failing because AI and food don't mix. It is
failing because the AI is the **premise** instead of the **pressure**.

A premise is a format. A viewer sees it once and the second video makes them no
new promise, because the promise was "an app picks it" and that has already been
kept. That is the same reason the high-watch-time, low-context videos don't
compound into anything: each one is satisfying on its own and empty across the
set. Watch time on those is rented. The account stays interchangeable.

Pressure is different. Pressure is a constraint that takes your choice away and
then makes you deal with what you find. The two best things in `scripts/` are
already built that way and neither is about AI:

- **Beard Papa's** — the machine sent you somewhere that discontinued the thing,
  and a stranger built you one anyway. The reel is her hands.
- **SomiSomi** — the machine sent you to taiyaki, and the reel is that Austin
  grew up around you while you weren't looking.

In both, the engine's only job was to get you standing there. That is the shape
that survives 200 episodes, because the supply of "what happened when I got
there" never runs out, and the supply of "look, an app" ran out at episode two.

**The change is small: the engine moves from subject to mechanism.** You do not
need a new account, a new voice, or a new career. You need the printer to be a
dice roll rather than a co-host.

## Why the dev content you've seen is bland (and why yours wouldn't be)

Dev content is bland because dev content is **screens**. Screens are grey,
monospace, and abstract — there is nothing in them to want. No amount of design
skill fixes that; it just makes a nicer grey.

You are in a rare position: you built software whose output is a **physical
object in the physical world**. A printed ticket, a paper bag, a cream puff in
daylight. You never have to film code. You film the *consequences* of code.
Almost nobody who builds gets to shoot their output on a counter in the sun.

So the aesthetic problem solves itself. The dev part is one flat sentence over
drive footage — footage that, per the RUN 04 notes, has nothing else to say. The
pretty part is everything else.

**Do not change how you talk.** The flat, underplayed voice ("say the true thing
even if the true thing is that it doesn't") is the differentiator, and it is the
exact opposite of dev-content voice. Keeping it is what stops the dev half from
reading as dev content at all.

## The thesis, in one line

**The machine finds. The human judges.**

The engine can read every feed in Austin and cannot taste anything. You are the
sensor. The stamp is the human half, and it is why anyone comes back — not for
the format, for the verdict. That thesis gets *more* resonant the more AI slop
there is around it, not less, which is what makes it long-lived.

## Seven formats that combine the two, pretty

### 1. The thing it got wrong
Failure as a recurring genre. It has already happened twice on its own —
discontinued puff, a 17-week-old high tea. `Digest.rawJson.groundingDrops` means
you are literally already logging the machine's lies.

The payoff is always the same and always pretty: you find something better in the
case. And it gives you a point of view almost no AI account has, because they are
all selling. You'd be the one showing where it breaks, from the inside.

### 2. I taught it a word
Change one rule in the ranker; the next ticket is the demo. RUN 04 already does
this — *"i had it searching nationwide so you could get it too. turns out i
couldn't get any of it. so now it looks for what's close first."*

Formalize it: every code change earns one reel, the change stated in one line
over the drive, and the trip is the test of the fix. Dev content where the unit
test is a pastry. Never shows a screen.

### 3. Passions, done with your rigor
The `passions` pillar is where flowery lives without effort — 600 years behind a
canelé, why a taiyaki is a fish. The visual is the treat; the depth is research.

Your dev-ness shows up here as **restraint**, not vocabulary: you verify, and you
say when you're working off stale information. That instinct is already in the
Rocheli script, in the note about checking the ambassadorships before saying them
out loud. That is a rarer thing to watch than prettiness.

### 4. It knows what season it is before Texas does
`runner/seasonal.py` leads the curve by design, and `_LOOKAHEAD_DAYS` means it
turns eight days early. "Fall flavours arrived and it is still ninety-eight
degrees" is already sitting in the shoot-day file, unused.

Recurring, calendar-shaped, and it comes back every single year. That is what a
long-living series looks like structurally.

### 5. The wall of tickets
The printed receipt is the brand object and it is already built — printer, stamp,
film mode, card art. Push on **accumulation**: the ticket on the passenger seat,
then pinned up, then forty of them stamped on a wall.

A viewer who sees forty tickets understands instantly that this has been going on
a long time and that there is something to join. Nothing else you can shoot buys
that feeling as cheaply.

### 6. You told me to go here
The Beard Papa's CTA already asks where else in Austin does this. Close the loop
on camera: a commenter's suggestion becomes a `Source` row, and the next reel is
you going. Say whose it was.

It is a dev action (you really do add the source) delivered as a social one, and
it feeds the strongest metric you have — 12 comments on 1,701 views on the Krispy
Kreme reel is a comment rate most food accounts don't get.

### 7. If you ever do want a screen
Film the **dashboard**, not the editor. `TicketFlip`, `CardArt`, the stamp, film
mode — that surface was designed. Seconds only, and only as texture.

## What not to do

- **Don't become an AI/coding account.** You already know you don't want to, and
  the want is data. Those accounts do well at a thing you would resent doing
  weekly for two years.
- **Don't explain the engine.** Every reel that explains how it works spends the
  viewer's attention on the least appetizing thing on screen. One line, over the
  drive, then back to food.
- **Don't hint at the turn in the hook.** Already written down in the Beard
  Papa's file and it is the single most transferable rule in there.
- **Don't add a follow CTA next to a comment CTA.** One ask.

## The one-sentence version

Keep the account, keep the voice, keep the printer — and stop letting the
software be the thing the video is about, because the video is about whether it
was good.
