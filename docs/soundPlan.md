# How sounds get chosen

A plan to discuss. The small trial below is built, and `boughtSounds.json` lists what is bought. The
question isn't how to play sounds, but how the lead developer, who can't hear, chooses them without the
user picking every file.

## What it comes down to

Choosing a sound is four jobs, and only one of them needs ears:

1. **Saying what is needed.** "A short, dry snap, 150 ms, bright, no tail, because it plays three times a
   second." This is design, and most of the result is decided here.
2. **Finding candidates.** Search, with words.
3. **Throwing out the wrong ones.** Too long, starts late, clips, too loud, has a tail, wrong pitch, two
   sounds in one file. All of this can be measured, and more exactly than by ear.
4. **Taste.** Whether it is satisfying, cheap or annoying after the hundredth time. Nothing here replaces
   the user.

So the user should only ever do the fourth, on a shortlist, and preferably without noticing.

## The ideas

### 1. Survival of the fittest, in the game (recommended)

Every sound starts with **three candidates, and the game shuffles all three**. Games want variants
anyway, so nobody hears a test, only variety. When something grates, one key means _not that one_, and
the last sound heard is out. Another means _more like that_. The votes go into a log, as F8 reports do. A
sound that lost its candidates gets new ones, searched near those that were liked.

- **For:** no listening sessions. Sounds are judged in the noise of a real fight, which is the only place
  where the verdict is right. It fits how we already work.
- **Against:** the first hour sounds uneven. "The last sound heard" is a guess in a crowd, so the key has
  to show the last three by name.

### 2. The audition board

A local page: one row per sound, a few candidates, a play button, a heart and a cross, and a fight to
play them over. About five seconds per candidate.

- **For:** exact and quick to make. Good for what is heard rarely but matters, such as a boss's death.
- **Against:** it is homework, and sounds chosen in silence are often too big for the game.

### 3. Borrowed ears

A model that listens. There are two kinds, and they are good at different things.

- **Matching** (CLAP, open licence): scores how well a sound fits a description, or resembles another
  sound. It is useful for sorting, and for "more like the ones that were liked".
- **Describing** (such as MiDashengLM, open licence, about 7 billion parameters): says in words what it
  hears. It is useful as an alarm: if "silk whip" comes back as "a door closes", the file is out.

Neither knows whether something is _good_. No study we found tested clips as short as ours, and the best
model in one benchmark, a paid one, got 6 out of 10. So they may sort and warn, never decide.

**Tried on this Mac (2026-12-29),** on 32 recordings of 16 known things from ESC-50 and 7 sounds made from formulas, none of them bought:

- **Matching works.** CLAP (`laion/larger_clap_general`) named 31 of 32 right out of the 16, 27 when they were cut to a second and 23 at 0.3 seconds. It may know some of them from its training. Of ours, which it can't know, it
  named 6 of 7 right, and put the last one second. It hears short noises as wind.
- **Describing isn't good enough.** Asked what is happening, Qwen2.5-Omni 7B got 9 of 16 recordings right and Audio Flamingo Next 10, both sure of themselves when wrong. Of short sounds
  made from formulas, Audio Flamingo got about 2 of 7, and called a deep thump an electronic beep. Asked for pitch and material, it called nearly everything a metallic click.
- **On our bought sounds matching is weaker:** 7 of 19 right out of 12 descriptions, and 11 among its first three, where guessing gives
  2 and 5. It knows swords, fire and deep impacts. It doesn't know magic ice or acid, so it can't rule those out. Bring
  every file to the same loudness first, as 24-bit ones are read as far too loud otherwise.
- **Likeness works best.** The same model turns each sound into a vector. Two sounds of one family were closer than two strangers in 97% of cases, and of 10 that the user had rejected as variations, 8 were less
  like the liked ones than those are like each other. It missed one that goes on with a second sound, and a fencing swing.
  `npm run sounds:alike` does this.

**Naming what a sound is, tried again (2026-12-29)** with a second model, PE-AV (`facebook/pe-av-base`, open licence), for `npm run sounds:alike -- --kinds`. Everything was chosen on 400 free recordings from ESC-50, cut to half
a second, and tried once on 153 bought sounds of 15 kinds, whose makers say in the file name what they are:

| Who listens                  | Free, 50 kinds | Ours, 15 kinds | Ours, among the first three |
| ---------------------------- | -------------- | -------------- | --------------------------- |
| CLAP alone, as before        | 56%            | 51%            | 82%                         |
| CLAP and PE-AV, with silence | 75%            | 65%            | 82%                         |

- **Silence around a short sound helps,** a quarter of a second before it, as the models otherwise miss how it begins. On free recordings that alone took CLAP from 56% to 64%.
- **It knows when it knows.** It says that it is sure of about half of ours, and is right in 84% of those. Of the others it is right in 47%, so then nobody should believe it.
- **Real things work and magic doesn't.** With a third model listening too, all 9 shots were named right, 19 of 21 footsteps and 13 of 14 punches, but none of 9 acids and 1 of 6 ices.
- **What didn't help:** the large PE-AV, Microsoft's CLAP as a third (67% on ours, and awkward to run), and naming a sound after the ones most like it, which only works among files of one series.
- **How alike two sounds are** is still up to CLAP alone, as `TWINS` and `STRANGERS` go by what the user said about its numbers.

**Whether a sound is good, no model can tell** (2026-12-29). Meta's Audiobox Aesthetics, which was made for rating sound, CLAP and PE-AV each rated 60 bought sounds that the user had voted on. Out of a liked and a rejected one, they pick
the liked one in 40 to 62% of cases, where a coin gets 50%, and the judge finds the rejected ones better made. Only its "complex" is a little better with 65%, which one of ten tries is by luck. Votes also say whether a sound fits its cue, which no
model was told.

**These models may also run on the user's PC,** bought sounds included, as it is theirs and in their home (the user, 2026-12-29).

**Our own sounds (2026-12-29).** The user is tired of searching Splice, and wants sounds that we make. Two ways were tried:

- **Built from layers,** with the `sound-effects` skill ([sfx-skill](https://github.com/owoevan-dev/sfx-skill), MIT, installed for the user in `~/.claude/skills`): a free recording (CC0) gives what the world makes, and
  synthesis adds weight, air or magic. Eight took a third of a second to build, and every value can be changed when the user says what is wrong. `npm run sounds:design`.
- **From descriptions,** with MOSS-SoundEffect 2 (Apache 2.0) on this Mac: about 20 seconds for each. It barks like a dog, but most
  short sounds come out as rumble or almost silent. That isn't the Mac's fault, as the processor alone makes the same. The 100 steps and 30 seconds that its makers
  recommend weren't tried, as each sound would take minutes. `npm run sounds:make`.
- **Parts from descriptions,** with Stable Audio 3 (small-sfx) on this Mac, since the user accepted its terms (2026-12-29): under a second for each, so one makes 24 and keeps the best by likeness and measurements.
  Branches, leaves, vines, ice, wings, cloth, air and footsteps are good, and flames and magic weren't. Ask for 1.0 s: what was asked for at 1.2 s came out as noise, which may be all that was wrong with flames. It makes the parts of a design, not whole sounds. `docs/soundDesigns/grownParts.json` says how those in the pack `grown` were made.
  Its licence leaves the sounds to us, but forbids using them to train other large models. WTFPL allows everything, so before such sounds go into the public repository, they need a note.
  It can also vary a sound that there is, for siblings: only our own and free ones, never bought ones, as Splice forbids that.

**What is heard at every attack has to be warm.** The user finds casts uncomfortable that have most of their energy above 2 kHz (47 to 84%), and likes the fire's, which has about 1% there and is short. Measure that before the
user hears one.

**One recording for each moment,** tried with nature (the user, 2026-12-29): one for the swing, one for the hit, and one more of each for heavy attacks. "The ear expects the same
audio pattern", so different recordings for the same thing trip it. The pitch still varies, or it would sound like a machine. It is better, says the user, so fire and static have it too, with the sounds that the user
chose for each. `tune sound.elementHighs` takes the edge off all elements at once.

**Finding variations** (the user, 2026-12-29): start from one sound that the user likes, buy one candidate at a time, compare it, and reject it if it is clearly unlike. The user only
hears those that are left. The first try, with one
leaf swing and five purchases: the model's favourite was "near identical" to the user, and the one that is nearly all high "completely
different". But it liked one better that the user found quite different than two that they found not bad, and its numbers for those change with how
much of a sound it hears. Looping a sound with pauses, which the user suggested, doesn't
help: the model already loops what is short, and with pauses it caught 6 of the 10 instead of 8. So it only sorts out strangers. Everything else, and what is left over, goes on the pile for the user.

### 4. Sounds as formulas

Made in code, as the icons and the ribbons are: noise, resonance, envelopes. Measurable, tunable, free,
with endless variants and no licence.

- **For:** magic, light, interface, shimmer, anything that doesn't exist. It can follow the game: a pitch
  that rises with each ribbon that is out.
- **Against:** poor at wood, cloth, flesh and hooves. It sounds like a toy if it has to do everything.

### 5. Recipes

A sound isn't a file but two or three **layers**: the snap, the body and the tail. A lash is a cloth snap
(bought), air (bought) and a glassy ring (a formula). A small library of about 80 good parts then gives
hundreds of sounds that belong together. This is how to spend few credits and still sound like one game.

## Where they come from

| Source                  | Good for                         | What to know                                                                                |
| ----------------------- | -------------------------------- | ------------------------------------------------------------------------------------------- |
| **Splice**              | Impacts, risers, textures, music | Has an official server for assistants (beta): search in plain words, find similar, download |
| **Sonniss GDC bundles** | Cloth, wood, creatures, places   | Free and large, made for games. Not for training models                                     |
| **Freesound, CC0 only** | Odd real things                  | Uneven quality                                                                              |
| **Formulas**            | Magic, light, interface          | Ours                                                                                        |

What we know about Splice:

- Searching is free, a new sound costs one credit, and downloading it again is free. At most 100 a day.
- Results come with name, tags, length, key and tempo, but the pages mention **no way to fetch a preview**.
  So a candidate can only be measured after paying one credit for it. With many credits to spare this is
  fine, and three candidates per sound is then the real price.
- The catalogue is described in musical terms. How good its sound effects are is under Found out.
- The licence allows sounds in games, also as plain sound effects, and keeps what was bought after
  cancelling. It forbids passing on the raw files. So they **stay out of git**, and a list of what was
  bought goes in instead. It also forbids training models on them. The terms of 2026-11-02 say not to
  "use the Sounds as source or training material for generative or other types of artificial intelligence
  models". The user read them and decided (2026-12-29) that a model may listen under these conditions: the
  sound is bought first, the model runs on this Mac or the user's PC, nothing is trained or tuned on it, and what the model
  says is only for keeping or rejecting that sound and is thrown away afterwards. No previews, and no
  collection of what models heard. If Splice ever says otherwise, that holds.

## Rules that make it work blind

- **A palette per character, written first,** as `artDirection.md` is for looks. Briar: wood, hooves, sap.
  The Hexdealer: card snaps, dying screens. Moiré: silk, glass, breath, and never metal. The Bloom: wet
  felt, and a music box that remembers the tune slightly wrong.
- **Everything with a pitch is in one key.** Pitch can be measured exactly. Forty hits at once then sound
  like a chord instead of an accident.
- **Loudness by importance, not by file:** what can kill you, then your own hits, then friends, then the
  rest. Few voices at once, and small hits merge into one bigger one.
- **A mix test without ears:** play a recorded fight into a file, and measure what drowns out what. "The
  boss's warning is 9 dB under the rats" is a bug that a test can find.

## Proposal

**5 as the form, 4 for magic, Splice and Sonniss for the rest, measured by scripts, and 1 to choose.** The
board (2) is for the few big moments, and the borrowed ears (3) come later, if sorting turns out to be the
slow part.

**First, a small trial that can fail cheaply:** the twelve sounds of one fight, such as steps, a lash, a
hit, a critical hit, a rat's bite and death, a warning, a dodge, loot falling, a rare falling, a level up
and the portal. With three candidates each, that is at most 36 credits. After one evening of play we know
whether the method works, before there is any system to regret.

## The trial, as built

- Every build makes the raw files ready first (`scripts/soundFolder.ts`): trimmed,
  at 48 kHz, equally loud by their loudest 50 ms, and without clipped ones. After adding or removing raw
  files, start `dev` again.
- `scripts/soundRecipes.ts` puts sounds together from pieces of raw files, such as a hoof and a plate for
  hooves on metal. A part can be cut, faded out, played higher, or made duller. Raw files that only recipes use
  have names without a dash.
- A sound keeps the name of its file wherever it is used, such as `punch-boxingGlove` for hooves, as votes
  go by it.
- `src/client/sound/cues.ts` says what there is to hear and how loud, `soundTriggers.ts` what sets it off,
  `voices.ts` what is heard of it, and `mixGraph.ts` how it is mixed. Music has a way in, and nothing in it.
- It is the browser's own Web Audio, without a library.
- **Strikes are a table** of what happens (`swing`, `hit`, `slam`) by what strikes (`blade`, `point`, `blunt`,
  `hoof`, `shot`, `magic`), see `strikeCells.ts`. Each kind of weapon says its material in `weaponKinds.ts`,
  and a skill that strikes with something else, or harder, says so in `SkillVfx.strike`. A cell without
  sounds borrows those of the closest material, or else the ones for any, so new skills and weapons need
  nothing of their own. Unique sounds are extras.
- **Elements are heard above the weapon,** see `elementSounds.ts`: as they are let go, as they land and as they go off. A weapon is quieter under one, and a staff is only its element. With two elements, both are heard. The
  terminal's `element` changes the sounds too.
- A warning swells until the area is hit, and `struck` is heard right then, whether it hits anyone or not. The mixer
  fits the swell to the time there is: it stretches a little, then waits or leaves out the beginning. Then it fades in,
  as it would begin in the middle of something loud.
- Every foot is heard as it is drawn coming down (`treads.ts`), so a file for steps has a single beat and begins
  at once. `?renderer=flat` has no feet, and goes by the distance.
- Steps go by what is under them: each deck of the town and the ground of each tileset says its `surface`.
- All effects are heard in one room, the same everywhere: `tune sound.room` sets how much of it, from 0 to 1. What is
  further away is quieter, duller, and has more of the room.
- Everything fades out at the card table, and before there is a character. While the game is paused, only ambience and
  music do, so that sounds the player asks for are heard, such as in the list of votes or from the terminal.
- A place has an `ambience`, and a prop or an entity may have a `hum`, heard near it. `ambienceLayers.ts` says which
  loops those are. A place's are the same everywhere, change with where we are, or come and go by themselves. `tune sound.ambience` makes
  them all louder or quieter.
- `tune sound.` lists what else can be tried while playing: the compressor, and `sound.ducking`, which is how much
  warnings, slams and critical hits turn everything else down.
- `soundworkshop` in the terminal, or `/sounds`, opens the sound library, which calls itself the sound workshop: the table and every other cue, to be
  heard in several situations and adjusted. `docs/workshops.md` says how to apply what the user sends. Votes there
  count as those with F7 do.
- **The sound workshop has two places for sounds that the game doesn't use.** "New sounds", at the top, are those that we made for a cue: probably good enough, and
  waiting for the user's ears. "Second chances", at the bottom, are the pile: what was bought and was bad where it was tried. Both are the same in the files. Its raw file goes into
  `sounds/pile`, and its entry in `boughtSounds.json` or `madeSounds.json` says `"pile": { "cue": "hit", "why": "Too bright" }`. `dev` and `play` serve it, but
  no build has it. What the user says comes by itself into `logs/spareSounds.jsonl`: move the file to `sounds/raw` for a home, or to `sounds/rejected`, and change its entry. Only the user throws a bought sound
  out, and only from the pile: "in case they're bad for the chosen case, but good for something else" (2026-12-29). What they vote out in the game goes on the pile.
- F7 votes on what was heard in the last 10 s, the most frequent first, into `logs/soundVotes.jsonl`, where the last line about a sound
  counts. Such a line can say why, also without a vote. Each sound can be played again there, on its own. The menu's settings set the loudness of everything, of effects and of the surroundings, and `volume` in the terminal that of everything. Music gets a slider once the game plays any.
- The `soundEngineer` agent measures the mix.
- Browsers that a script controls play nothing. Tests read `window.game.sound.counts` instead.

## Tools

- `npm run sounds:alike -- <new.wav> <liked.wav>...`: whether a sound belongs to those that the user likes, by a local model that listens.
  Run it on every variation before the user hears it, and leave what doesn't belong on the pile. "Borrowed ears" says what such models may hear, and how well they do.
- `npm run sounds:alike -- --kinds <wavs>`: what sounds are, such as a whoosh or a footstep. Believe it where it is sure. It doesn't know magic.
- `npm run sounds:design -- <name>`: builds the sounds of `docs/soundDesigns/<name>.sfx.json` from layers and free recordings, in a second, and puts each
  where `docs/madeSounds.json` says, such as on the pile of the sound workshop. The `sound-effects` skill says how to design them. Such sounds are ours, and may be passed on.
- `npm run sounds:make -- <file>`: the same from descriptions, with a model on this Mac. Not good enough yet, see "Our own sounds".

## To decide

1. Judge while playing (1), on a page (2), or both?

## Decided

- 2026-12-23: Splice may be used, and `CLAUDE.md` says how its credits may be spent. There are thousands. The user connects it,
  and exploring it comes first in MVP-3, because it is the largest unknown.
- 2026-12-29: The lead developer has an allowance of 1,000 credits, to be spent as they see fit, without asking. It began that day, and nothing bought before counts. `npm run sounds:credits` says what is left.
  The user still hears what is in doubt, and what they said yes to doesn't come out of it.
- 2026-12-23: It sounds heavier than it looks, and closer to real than to toys. The user counts on effects
  and mixing for the rest.
- 2026-12-23: The raw files stay out of git, in `sounds/raw`, and `boughtSounds.json` lists them, so that
  they can be fetched again for free through Splice's server by `id`. Its download links die after two
  minutes. The long code in `page` is the file's SHA-256.

## Found out

- Splice has enough real sound effects, most of them recorded for games and in sets of variants. Searching
  with few plain words and tags works better than long descriptions.
- Sounds of one cue should be alike in texture and length. Files of the same name with another number often aren't: "they're not siblings! They're
  often so darn different, and I HATE IT!" (the user, 2026-12-28). So a single good one that varies in pitch is better than several.
- For a new kind of sound, numbered links that the user can say yes or no to are still the surest way. Since the allowance, a sound may also be bought first and heard later.
- Bought files aren't ready to play. Many start 30 to 70 ms late, and their loudness differs by 20 dB, so
  each needs trimming and levelling.
- A clipped sound, whose peaks are cut off flat, seems compressed to the user, "like it's from an old
  arcade game". That is far from real, so clipped files are left out. It can be measured: several samples
  in a row at the maximum.
