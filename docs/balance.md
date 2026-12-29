# Balance

What the numbers of the game should come to, how that is measured, and what is still open. Agreed with the user
on 2026-12-26: the goals come first, then everything is measured against them, and only then do skills and loot change.
Only the basic skills, classes and starting weapons go by the curve yet, at level 1.

## The ideal numbers

Everything starts from one mob, whose health is fixed. Players are scaled to kill it in the time that feels right.

| Level 1            | Ideal mob | Player                            |
| ------------------ | --------- | --------------------------------- |
| Health             | 50        | 100                               |
| Damage per second  | 10        | 25: builder 17, spender 33        |
| Attack damage      |           | 10                                |
| Spell power        |           | 20                                |
| Critical hits      |           | 5% chance, 50% more damage        |
| Falls to the other | in 2 s    | in 10 s, without healing or armor |

- **Half the time goes into building and half into spending,** about 6 s each. The user may lean towards more spending
  later: 40 to 60 would make it 16 and 31.
- **Against five enemies** a player deals three times as much as against one: 75 at level 1.
- **Everything doubles every 10 levels,** along `getPowerFactor`. Percentages stay as they are.

| Level | Attack damage; spell power is twice that | Player's damage per second | Player's health | Mob's health | Mob's damage |
| ----- | ---------------------------------------- | -------------------------- | --------------- | ------------ | ------------ |
| 1     | 10                                       | 25                         | 100             | 50           | 10           |
| 11    | 20                                       | 50                         | 200             | 100          | 20           |
| 21    | 40                                       | 100                        | 400             | 200          | 40           |
| 51    | 320                                      | 800                        | 3,200           | 1,600        | 320          |
| 100   | 9,550                                    | 23,900                     | 95,500          | 47,800       | 9,550        |

**Spell power comes in twice as many points as attack damage** (the user, 2026-12-26), so that small amounts of it on an item don't look like
nothing. A point is worth half as much, and skills take half as large a share: `powerWorth.ts` is the one place that says so. Damage stayed the same.

**Where a player's 10 and 20 come from.** Half is the class's own and half the first weapon's, so that nobody is ever helpless.
The class's half may grow a little with levels, so that a level 50 player can fight rats with their fists (the user). That isn't built: today it stays the same, and gear brings the rest. Once it grows, weapons have to grow less.

**Only bases give attack damage and spell power, never affixes** (the user, 2026-12-26). Anything without such an affix would
be worthless. So power goes up in leaps, at each level where new bases of weapons begin, and in between it falls behind the curve
a little. There are bases for 1 and 8 today, and the next are planned for 12, 16 and 21. As the class's half stays, weapons grow for both:
2.2 times from the first base to the second, for a total of 1.6.

**The band.** Half to 3 times the curve is fine, as early gear is spiky and jumps about. Above that it is looked at, and near
10 times something is broken. What counts is the typical one of many simulated players. The luckiest are listed apart.

## What a skill costs

For each second that it takes to use, without a cooldown:

|         | One power only                                | Both powers |
| ------- | --------------------------------------------- | ----------- |
| Builder | 100% of attack damage, or 50% of spell power  | 70% + 35%   |
| Spender | 200% of attack damage, or 100% of spell power | 140% + 70%  |

Anything between is fine too, such as 85% attack damage and 18% spell power. With 10 and 20 of them that makes 14 and 28, and critical hits
and statuses such as bleeding turn those into 17 and 33. Someone with 20 attack damage, or 40 spell power, and nothing of the other gets 20 from a
pure builder, and a hybrid 10, so gear and skills have to match.

## What a difficulty asks for

The user, 2026-12-28. Simulated players, who wear whatever they find, are at about 1.8 times the curve from level 6 on, as gear got better.

- **Normal puts them on par again:** monsters have 1.8 times the health at level 10, and deal the same damage.
- **Hard expects a build:** 3 times the health and 1.4 times the damage. The numbers are in `difficulties.ts`, and `progression.md` has more about both.
- **A single hit on Hard takes up to 1.4 times** what it does on Normal, so the largest of a boss leaves a typical player with next to nothing.

## What a warned attack takes

The user, 2026-12-28: "Especially telegraphed ones. These should hurt like a truck!" Whoever stands in a warning should gasp, and whoever gets out feel
clever. `warnedAttacks.ts` is the one place that says how much, as a share of a typical player's health, which is that of the curve. It follows from how long
the attack warns:

| Warning         | 0.8 s | 0.9 s | 1 s | 1.3 s | 1.5 s | 2 s and more |
| --------------- | ----- | ----- | --- | ----- | ----- | ------------ |
| Any monster     | 33%   | 37%   | 40% | 50%   | 50%   | 50%          |
| Allowed a boss  | 33%   | 37%   | 40% | 50%   | 57%   | 70%          |
| Done in passing | 17%   | 18%   | 20% | 25%   | 25%   | 25%          |

- **Done in passing** is what ties its user up for less than 1.5 s, wind-up and recovery together, such as a Vendling's can. It comes again and again and leaves no opening.
- **What can hit someone several times** while they just stand there shares 90%, such as three waves of 30%. The same goes for all that one attack
  lands within two seconds. So none kills from full health at once on Normal, also not with two of its parts.
- **Magic and rare monsters** multiply by 1.15 and 1.3 as always, so an elite may go a little beyond.
- **The first three rifts take 45%, 59% and 77% of it,** for someone who has never seen a warning. That is the buff `goingEasy`.
- **What comes without a warning stayed as it was,** at most 10%.
- **In a rift above one's own level** the largest may kill from full health. That is the risk one takes.
- **A warned attack costs half of what it deals** in the auction, `warnedCost`. So they come as often as when they dealt half as much, and nobody bites more often.
- **A new monster** uses `defineWarnedAttack` with `getWarnedDamage`, or `defineBasicAttack`. `warnedAttacks.test.ts` plays every attack, measures its warning, and fails
  if it takes more than that allows, or so little that nobody minds.

### How attacks aim

The user, 2026-12-28: monsters turn after their target while they attack, so that moving still beats them, but only if one keeps moving or times it well.

| What                        | Degrees a second | Which                                                     |
| --------------------------- | ---------------- | --------------------------------------------------------- |
| Shots, and what goes far    | 20               | Flurry Rat, a Stray's roll, a rat's charge as it winds up |
| Strikes right in front      | 60               | Claws, bites, bags and shoves                             |
| Heavy strikes               | 17               | Brute, Floor Model, and not at all in the last third      |
| A Quill Rat's volley        | 45               | Five spines, 0.2 s apart, turning in between              |
| What falls on a spot        | none             | Spitters, a Vendling's can                                |
| What is all around its user | none             | A Browser's outburst, elite modifiers and the like        |

- **What is warned of holds still for its last 0.2 s,** and a heavy strike for the last third of its warning. So a Brute's turns by 11 degrees, and by what is left
  of the turn that it is in.
- **What gives no warning turns until it lets go,** which is over so soon that only the Quill Rat's volley makes much of it.
- **`node --no-warnings scripts/measureSidesteps.ts`** has someone walk to the side and counts the hits. `--step 0.5` has them stop after half a second.
  2 m from a Brute, whoever sets off up to half a second before it lands gets away, as long as they walk on. Six metres from a Quill Rat, three of its five spines hit whoever stops then, and none whoever walks on.

### Whoever is heavy turns with their weight

The user, 2026-12-29: "the fact the brute rotates easy before attacks undermines heaviness a lot more than steps." So the Brute, the Floor Model and the Steamer Trunk
gather way as they turn, and have to slow down again, see `heavyTurns.ts`. Half a turn takes them about 1.5 s, 1.8 s and 1.4 s, where it was 0.8 s, 1 s and 0.9 s.

- **Going around a Brute is worth it, and running in circles isn't.** `node --no-warnings scripts/measureCircling.ts` has someone do either for a minute. At 2 to 3 m, someone who
  keeps to its back and attacks is there for 75% to 85% of the time, where it was up to 37%. Its backfist hits them 7 to 9 times a minute if they take no notice of the warning. Someone who runs
  in circles was never hit, and now is 7 to 12 times a minute, as it waits for them to come round.
- **A Floor Model has no answer** to someone at its back, as before, and is hit from there for longer.

Measured by `npm run danger` with 36 rifts each, before and after on the same day. How many of 100 uses hit someone, and deaths per player and rift:

| Rift    | A Brute's smash | A Floor Model's bed | Deaths      |
| ------- | --------------- | ------------------- | ----------- |
| 5       | 18 → 13         | 17 → 14             | 0.17 → 0.06 |
| 8       | 12 → 11         | 12 → 10             | 0.06 → 0.07 |
| 10      | 12 → 11         | 15 → 12             | 0.09 → 0.07 |
| Hard 5  | 17 → 17         | 20 → 14             | 0.46 → 0.43 |
| Hard 10 | 16 → 14         | 17 → 12             | 0.48 → 0.41 |

A backfist is rare there, with 11 uses in rift 10 and 22 on Hard, of which about a quarter hit. The simulated players don't try to get to anyone's back, so this says little about those
who do.

### Surviving one mistake

**Someone naked survives one use of any skill of any enemy but a boss,** from full health, standing still, in a rift of their own level, also from a rare one on Hard (the user,
2026-12-28). `surviving.test.ts` plays all of them, from level 1 to 20. The largest take 73% then, a Brute's and a Floor Model's, and 40% from an ordinary one on Normal.

**One breaks it:** the storm of someone Stormbound, when two of its bolts land on the same spot. That is about 3 in 100 of its storms for someone right beside it, and takes 101% from a rare one on
Normal, 126% from a magic one on Hard and 142% from a rare one on Hard, with the static that follows. One bolt takes 67% at most. Up to the user.

### Up to level 20

Measured by `npm run numbers` on 2026-12-29, for discussing levels 11 to 20. It plays with bases that begin at 12, 16 and 21, which don't exist in the game yet, and with affixes that grow
as they do now. Damage against one enemy, as a multiple of the curve, and how many seconds a typical player lasts against one mob of their level:

| Build             | Damage at 10 | 15  | 20  | 21  | Lasts at 10 | 15   | 20    | 21    |
| ----------------- | ------------ | --- | --- | --- | ----------- | ---- | ----- | ----- |
| Warden, attack    | 2.6          | 2.3 | 2.2 | 2.8 | 72 s        | 95 s | 118 s | 240 s |
| Warden, spell     | 1.5          | 1.5 | 1.4 | 1.8 | 60 s        | 76 s | 72 s  | 119 s |
| Dancer, attack    | 2.8          | 2.7 | 3.0 | 3.9 | 43 s        | 57 s | 53 s  | 80 s  |
| Dancer, spell     | 1.8          | 1.6 | 1.6 | 2.2 | 42 s        | 49 s | 43 s  | 57 s  |
| Hexdealer, attack | 2.5          | 2.5 | 2.4 | 3.2 | 44 s        | 52 s | 65 s  | 124 s |
| Hexdealer, spell  | 1.4          | 1.4 | 1.2 | 1.8 | 42 s        | 40 s | 43 s  | 64 s  |

- **Damage doesn't run away.** All of it stays in the band, and by about as much as at level 10.
- **Defences do, for the lucky.** The seconds are worked out rather than fought: one ordinary mob that hits once a second, without healing. From level 12 on, where the third bases begin, evasion and barrier together can cancel such
  small hits, and whoever has enough of both is never worn down. At 16 that is so for the luckier Wardens, and at 21 for the typical one who mixes both powers, who is missing in the table for
  that reason. At level 10 the luckiest lasts 232 s. Whether that also holds against packs, and warned attacks, isn't measured.
- **Spell power is behind** at every level: 50% to 65% of what attack damage deals to one enemy. Against five it is closer, at 50% to 80%.
- **Level 21 is a leap** of about 30% in damage, or 40% for spells, and up to twice as long alive, as its base comes on top of nearly the best affixes.
- **The changes to attacks since Guardian's Fury** (0cef7dae, 2026-12-28) hardly show in this measurement. Only the Ballast Gun moved: for a Warden it went from 42% behind the usual weapon to 12%
  against one enemy, and from 63% to 72% behind against five. Only a deck of cards is weaker there.

### How dangerous rifts are

`npm run danger` has simulated players clear whole rifts, who see a warning in time nine times out of ten. Per player and rift, all classes alone and in pairs, 24
rifts each, on 2026-12-28. Their levels came at the pace of that day, with level 5 after 2.1 rifts:

| Rift    | Warned hit, the middle one | Close calls, below 35% | Deaths    | At full health | Warned attacks a minute |
| ------- | -------------------------- | ---------------------- | --------- | -------------- | ----------------------- |
| 1       | 10% → 10%                  | 2.4 → 2.4              | 1.6 → 1.7 | 45% → 41%      | 22 → 20                 |
| 3       | 10% → 18%                  | 0.9 → 1.0              | 0.6 → 0.7 | 59% → 59%      | 32 → 26                 |
| 5       | 13% → 28%                  | 0.6 → 1.2              | 0.3 → 0.5 | 73% → 71%      | 23 → 27                 |
| 8       | 15% → 32%                  | 0.3 → 1.2              | 0.1 → 0.4 | 82% → 73%      | 25 → 25                 |
| 10      | 16% → 34%                  | 0.1 → 0.6              | 0.1 → 0.3 | 87% → 82%      | 27 → 26                 |
| Hard 5  | 15% → 34%                  | 1.2 → 2.4              | 0.7 → 1.1 | 72% → 65%      | 31 → 28                 |
| Hard 10 | 24% → 53%                  | 1.4 → 5.2              | 0.8 → 2.9 | 81% → 76%      | 30 → 32                 |

**With health by level and attacks that aim,** the same measurement, 18 rifts each, before and after on the same day. The numbers above were measured with players who
reached level 10 with their first kill, as levels were counted in the wrong unit. That is fixed in both columns here:

| Rift    | Warned hit, the middle one | Largest hit | Close calls, below 35% | Deaths    | At full health |
| ------- | -------------------------- | ----------- | ---------------------- | --------- | -------------- |
| 1       | 10% → 10%                  | 26% → 22%   | 2.9 → 1.8              | 1.9 → 1.3 | 42% → 44%      |
| 5       | 31% → 23%                  | 73% → 53%   | 1.5 → 0.4              | 0.6 → 0.2 | 70% → 71%      |
| 10      | 32% → 20%                  | 86% → 47%   | 1.3 → 0.2              | 0.4 → 0   | 86% → 83%      |
| Hard 10 | 49% → 29%                  | 127% → 64%  | 3.7 → 2.0              | 2.4 → 0.7 | 78% → 73%      |

- **Health outweighs aiming by far.** Rifts are a lot safer than before, also on Hard, before any item for defence is designed.
- **A Brute's smash landed more often,** until it turned with its weight, see above: on 15 of 100 uses instead of 10 in rift 10, and 18 instead of 12 on Hard. The players step out of a warning again whenever it has caught up
  with them, as people do, so they still get away from most.
- **A Quill Rat's volley loses more to armor,** which takes most of small hits. At level 10 it deals about 30% less to the same player than its two spines did, though
  both come to 10 before armor.
- **They are hurt a little more than people.** In the game that the user played on 2026-12-27, a simulated Hexdealer and Warden die up to once in four rifts from rift 3 to 7, where
  nobody did, and are at full health for 77% to 94% of the time, where the two were for 85% and 96%. Their largest hits were alike, 26% to 38% next to 30%.
- **In the first rifts they are much worse than people,** and die to basic attacks, which didn't change. They neither retreat nor learn. So rifts 1 to 3 only say what changed.
- **Alone it is harder** for those who can't heal themselves, such as the Hexdealer.
- **They don't pick up loot,** nor go home to rest, and give up after 14 minutes, as a third to a half do on Hard 10.

## What an affix gives

The user, 2026-12-28. In damage, for one affix whose tier is T3 on an item of the player's own level:

| Affix                                                                      | Damage     |
| -------------------------------------------------------------------------- | ---------- |
| Always, such as Mighty                                                     | 5%         |
| With a condition, such as against Burning, while moving or after a dodge   | 10% to 20% |
| With a rare one: against Stunned, Airborne, Frozen or Dazed, on low health | 30% to 40% |

- **Whoever specialises may go above the curve.** Six pieces with a condition for Might come to about 90% on average rolls, as a reward.
- **Ferocity has three times as many points as Might,** as it counts for critical hits only. Precision and haste with a condition have fewer.
- **Armor, thorns and health** with a condition stay about as they were.

## A draft budget for each category of skill

A draft by the lead developer, 2026-12-26, for the user to decide on. Everything is measured per second against one
enemy who stands still, with the gear a class starts with. **A builder is 1×.**

| Category                   | Budget                                                                                                    | Why                                          |
| -------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Basic                      | 1×                                                                                                        | It also fills the resource, in about 6 s     |
| Secondary                  | 2×                                                                                                        | A full resource lasts about 6 s              |
| Offense                    | per use, what a spender deals in that time, and a quarter of a builder second for each second of cooldown | Pressing it must always beat not pressing it |
| Offense, set up well       | two to four times that                                                                                    | The set-up cost time and resource            |
| Support, movement, utility | next to no damage                                                                                         | They are paid for with what they do          |

- **Several enemies:** a skill for one enemy may deal up to a fifth more against that one. One that hits everybody
  counts with five enemies, and 3 to 5 times its single damage is fine there.
- **Risk:** what only works up close may deal about a tenth more than what works from afar.
- **Resources that fill faster** pay for less. A hand of cards takes 4 s to draw, so all five together may deal about
  3.5 s worth of a builder on top of what one deals meanwhile.
- **What someone does with their hands** also grows with attack damage, such as a card that is thrown or swung. What goes
  off by itself grows with spell power alone.
- **Combinations aren't in the budget.** What is fun to abuse stays, see `buildDesign.md`.

## How it is measured

`npm run numbers` plays it through and writes `src/numberWorkshop/measured.json`, which the number workshop draws
next to the curve. The goals above are code there, in `expectedCurve.ts` and `src/content/levelPace.ts`.

- **Fights:** a player stands 2.6 m from one or five enemies that never fall, and uses only their builder and spender. They
  spend once the resource is full, until it is empty. Bleeding and the like count.
- **Gear:** simulated players clear real rifts of their own level, alone and completely, at the pace in
  `progression.md`. They wear whatever is best for them. One kind wants only attack damage, one only spell power, and one
  both.
- **Skills that suit them:** those who want attack damage, or both powers, use Guardian's Fury or 52 Pickup instead of the spender that
  their class starts with. Until 2026-12-26 everyone used the latter, which made attack damage look far too weak. A Dancer who wants only
  spell power uses Chassé and Fan Dance. See `FITTING_BASICS` in `measureNumbers.ts`.
- **Conditions don't matter:** what holds only sometimes counts for half of what it says, always. Affixes that do something
  when something happens count for nothing. The file lists them.
- **What gear is worth** (`npm run numbers -- --gear`, 88 s), at level 10, for `measuredGear.json`:
  - An affix: the same player in the same fight with one of it and with none.
  - A base: the same with it instead of what they wear there, without affixes, next to the average of all that they could wear there. One-handed weapons
    are worn in both hands, unless they only work alone.
  - A place, such as the torso: everything they wear there and nothing.
  - A type of damage: how many players use it, and how much more those deal than others like them. The latter is also there for affixes and bases, and is
    far less exact.
- **New bases are worn from the level on at which they begin** (the user), with the affixes of the weapon before them.
- **Beyond level 10** there are no rifts yet. There it is measured as if today's rules went on, with new bases at 12, 16, 21 and then every 5 levels. Until 2026-12-28 the affixes there
  were still those of level 10, which made everyone fall behind. Now the middle player stays at about 3 times the curve from level 10 to 50 against one enemy, but health doesn't keep up.

## Where the game was on 2026-12-26

Measured before anything was changed for the curve. The workshop has the current numbers.

- **At level 1 everyone deals too much against one enemy,** but within the band: the Dancer 1.2×, the Warden 1.9× and the Hexdealer
  2.4×. Against five enemies the first two stay in it, and the Hexdealer is at 9×.
- **By level 10 most are above the band.** Against one enemy it is 2.5× to 7.6×. Against five it is up to 33× for a
  Hexdealer who wants spell power.
- **Two things that aren't on the curve cause most of the growth:** a second weapon, which made attacks 30% faster until 2026-12-28, and "of
  the Sidestep", which rolls on five slots and multiplies with itself. Counted for half that is 1.8×, and just after a dodge 3×.
- **From about level 20 on everyone falls behind,** down to 0.2× to 0.5× at level 50. No affix gives attack damage or
  spell power, so once someone has the best bases, neither grows any more. Affixes that count in points only keep up with levels.
- **Attack damage and spell power aren't worth the same.** Outfits have 3 of one or 10 of the other. So spell power is the better
  choice for the Warden and the Hexdealer.
- **Staying alive starts out right,** at 10 to 14 s. It rises to 15 to 20 s with the first gear, and falls below 10 s between levels 16 and
  25, as health grows far more slowly than it should.
- **A rift gives about 30 items at every level,** of which a player wears 6 to 8 after the first, and about one from
  level 10 on. Rares go from 1 to 15 of them.

## Level 1 since then

`npm run numbers -- --start` prints it in seconds, for every pair of a builder and a spender.

- **Against one enemy every pair deals 0.85 to 1.2 times what it should.** Against five it is 0.9 to 1.6 times for the
  Warden, 1.3 to 1.5 for the Dancer, and 1.3 to 3 for the Hexdealer, whose cards each hit everyone where they land.
- **All basic skills grow with both powers,** each leaning towards the one that suits it.
- **Static's lightning deals half as much as before,** which is 50% of spell power now. Each of those who are shocked strikes everyone near
  them, so five enemies in a heap took it 25 times.
- **Skills with a cooldown deal at level 1 what they did before.** By the draft budget above, only Judgement is far over it, at about
  1.7 times.
- **Everyone follows the curve up to level 50 against one enemy,** within the band, since weapon bases carry it and of the Sidestep gives points of Might instead of 25% more damage. Where each class stands at every level is in the number workshop.
- **Against five enemies it is up to 4 times the curve at level 10,** for a Warden with attack damage, and up to 4.6 at level 50. The curve for five already is three times that for one. So the Hexdealer deals 6 to 7 times as much to five as to one, at level 1 already, where hitting all five is 5 times. Neither lightning nor their resource is the cause, as builders fill as much from a crowd as from one, see `resourceGain.test.ts`. At level 1:
  - **The Hexdealer's builder** hits all five, for 5 times. The Spread is at 9.8 times, as only the middle one of five cards reaches a lone enemy. With all cards on one spot it is 5.
- **A lightning strike deals no more to a crowd than to one,** as a third of it jumps to others. That halved groups at level 50 for hybrids and changed next to nothing at level 10.
- **Affixes that turn a weapon into another type are the strongest by far** (measured at level 10): Kindled adds up to 34%, Honed 26% and Electrified 26%, and
  30% alignment up to 17%, as Barbed does. The status that comes with the type is what deals it. Everything else adds 5% at most, plain Might
  under 3%, Precision 1% and Ferocity 0.3%.
- **More static buildup adds little,** up to 3% for Sparking. Being static at all is what counts.
- **Types of damage are close to each other** at level 10. A third of all players each use static, fire and kinetic, and more than half physical. Those who use
  static deal 8% more than others like them, fire 4% more, and nature 6% less.
- **Lightning isn't weaker than other statuses.** It is about a fifth of what static deals, as bleeding is of physical and burning of fire. Poison takes
  less, at 8% of nature, as it also weakens and kills early, which fights without an end can't show.
- **Poison finishes someone about as fast as burning does:** alone with a spear, 8 s for 150 health where fire takes 9 s and plain hits 10, and 85 s for
  1500 health, where fire takes 81 s and plain hits 103 (2026-12-26).
- **Needles and tarot decks are within the range of other spell weapons** at level 10, since a deck takes both hands and a needle gives 2 spell power,
  a fifth of what it did. Two needles count both of their stats on every hit, while two swords take turns with their damage. Against the average weapon a needle adds up to 11%, a deck up to 34% for those who want spell power, and a staff up to 35%.
- **What someone can do with attack damage depends on their spender.** Pinning Spear grows with it only while they hold a spear, and The Spread
  never does. Guardian's Fury and 52 Pickup do. A Warden with two swords deals 0.8 times the curve with the first and 2 times with
  the third, in plain clothes for attack damage at level 10. `npm run numbers -- --builds` prints every pair.
- **A rapier alone keeps up with two swords,** within 5%, since it deals more than any other one-handed base. Its base damage is halved while the other hand
  isn't empty (`WeaponDef.pairedShare`), so that with anything beside it it is worse than two swords, as the user designed it. Before 2026-12-27 it wasn't, and every
  simulated player for attack damage held one next to a fast gun.
- **Simulated players choose weapons by stats alone.** On 2026-12-27 most of those for attack damage hold two Bolt Throwers, a middling pair in a fight, and none the Overlock,
  which deals 59% more than the middle one for a Warden. What each weapon is worth comes from fights, see Weapons in the number workshop.
- **Clothes gave attack damage and spell power until 2026-12-28.** All simulated players wore only those that did. Without them, the middle one is at about 1.8 times the
  curve from level 6 to 50 against one enemy, instead of 3.
- **Clothes for defence cost about 6% of damage** in the chest slot, next to the average there.
- **Unique weapons fall behind** at level 10, as their bases don't grow.
- **Tiers made level 10 weaker** by up to a quarter, as the numbers from before are the best that can roll at level 1, not the usual.
- **Monsters haven't changed,** so fights take about twice as long.

## The pace of 2026-12-28

Medians of 144 simulated players of all classes and builds, in Normal rifts of their own level, by how many rifts they had cleared before. Speed is how fast they kill the
monsters there, by their stats, next to a new player in rift 1. They only wear what drops, and nothing from shops.

| Rift                    | 1    | 2    | 3    | 4    | 5    | 6    | 7    | 8    | 9    | 10   |
| ----------------------- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| Level, before           | 1    | 2    | 3    | 4    | 5    | 6    | 7    | 8    | 8    | 9    |
| Speed, before           | 1.00 | 1.41 | 1.47 | 1.36 | 1.31 | 1.31 | 1.43 | 1.48 | 1.57 | 1.37 |
| Level, now              | 1    | 4    | 6    | 7    | 8    | 8    | 9    | 9    | 10   | 10   |
| Speed, now              | 1.00 | 1.07 | 1.02 | 1.06 | 1.21 | 1.65 | 1.55 | 1.70 | 1.51 | 1.59 |
| Seconds to live, before | 1.00 | 1.46 | 1.58 | 1.57 | 1.56 | 1.52 | 1.59 | 1.49 | 1.52 | 1.40 |
| Seconds to live, now    | 1.00 | 1.23 | 1.34 | 1.49 | 1.41 | 1.52 | 1.42 | 1.49 | 1.41 | 1.42 |

- **Nobody falls behind where they started,** but between levels 4 and 7 gear only keeps up with the rifts, where it was 30 to 45% ahead before.
- **The higher bases bring a leap** of a third to a half in speed at level 8.

## The loot queue of new players

Measured on 2026-12-28 with everything that was on the branch `weapon-skills` then. It changes how soon someone is dressed who doesn't sort through their loot. In pieces of gear picked up in the order in which they drop, medians of 600 new
players of each class, who are alone. "As good" is by the stats of each piece, next to the worst roll of the set's.

| Until every slot but the hands' weapons | is filled, before | now | has something as good as the set's, before | now |
| --------------------------------------- | ----------------- | --- | ------------------------------------------ | --- |
| Warden                                  | 24                | 10  | 66                                         | 10  |
| Dancer                                  | 21                | 9   | over 100                                   | 9   |
| Hexdealer                               | 20                | 8   | 97                                         | 9   |

A first rift drops about 25 pieces, with the queue as without it. The queue is empty before its end.

**It makes nobody faster who tries on everything,** as simulated players do. Medians of 306 of them, next to a new player in rift 1:

| Rift                              | 1    | 2    | 3    | 4    | 5    | 6    |
| --------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- |
| Speed, before                     | 1.00 | 0.95 | 0.89 | 1.02 | 1.11 | 1.45 |
| Speed, now                        | 1.00 | 0.97 | 0.90 | 0.99 | 1.08 | 1.45 |
| Seconds to live, before           | 1.00 | 1.26 | 1.30 | 1.38 | 1.40 | 1.47 |
| Seconds to live, now              | 1.00 | 1.31 | 1.32 | 1.36 | 1.36 | 1.47 |
| Speed without Normal's own health | 1.00 | 1.19 | 1.24 | 1.47 | 1.71 | 2.30 |

- **What holds them back is mostly the health that Normal adds,** which begins at level 2 and is 1.2 to 1.5 times in these rifts, before anyone has a build.
- **A class whose own power grew with levels** would make it 1.08, 1.05 and 1.20 in rifts 2 to 4, and a base of weapons at level 4 in between 0.97, 1.06 and 1.16. Neither is built.

## Open questions

For the user to decide:

- **What do skills with a cooldown cost?** They come on top of the 25, and are left out for now. The draft budget above has a suggestion.
- **How much do healing, barriers and thorns count?** The player's 10 s are without any of them. A full healer could heal about as much as
  they would otherwise deal.
- **Should a specialist deal more than a hybrid?** With the prices above, 20 attack damage beat 10 and 20 spell power by 40%.
- **What is each real monster worth in ideal mobs, and what is a pack?** The workshop shows the first as it is today. Four ideal mobs would kill a player in 2.5 s, where the older budget below wants 4 to 8 s for a pack.
- **How does each class differ?** The Hexdealer draws a hand in 4 s and throws it at once. The Dancer undresses to fill up,
  faster and more fragile with every ribbon, and wears her armor again once she has spent it.
- **What becomes of unique weapons?** They have one base for all levels, so the second bases already beat them.
- **Should clothes get new bases too?** Health and armor on them stay the same today.
- **How high may the best second and the best five go?** They are measured, but have no goal.

Missing from the measurements:

- **Resistances and their wearing down, natural recovery, vampirism and thorns.** None of them count towards staying alive.
- **Moving, dodging and missing.** Everybody stands still and always hits, so these are upper limits.
- **Mementos.** Nobody crafts, so real gear is better than this.
- **Groups.** One player gets all the loot here.
- **Uniques** count for their stats alone, and nobody turns into something else.
- **How long a rift takes.** The pace counts rifts, not minutes.

## A budget for monsters

Older than the curve above, and the source of today's monsters. Everything is measured against two numbers of the player.
Once monsters go by the curve, P is 25 and E is 100 at level 1.

### The two numbers

- **P, the player's damage per second** against one target, with their main attack and the gear they
  start with. On 2026-12-21, before levels and the changes to skills and weapons that followed, it was
  about 38 for Briar and 32 for the Hexdealer, so measure anew before relying on it: a grunt of 42 health falls in
  1.1 and 1.3 seconds. Bleeding and other effects count, because they are part of the damage.
- **E, the player's health,** with barrier and what armor takes from a typical hit. Briar has 140, the
  Hexdealer 100.

### Health: how long it should take to kill

Health = P × seconds × the share that gets through.

| Role                               | Seconds, alone | Examples                  |
| ---------------------------------- | -------------- | ------------------------- |
| One of a swarm                     | about 0.6      | bloom rat                 |
| Fodder, dangerous only in numbers  | 1.3–2          | grunt, rimeling, spitters |
| Support, a priority to kill        | 2–2.5          | mender                    |
| Bruiser                            | about 5        | brute                     |
| Magic: ×2 health                   | 2–6            | any kind                  |
| Rare: (health + 130) × 2.5, titled | 10–20          | any kind                  |
| Boss                               | 40–60          | The Unhugged              |

**A unit shares what being rare adds,** so a rare swarm is about as much to kill as a rare brute, see
`progression.md`.

**No monster dies to one ordinary hit** at the start, not even one of a swarm, which takes two. The user asked for this on
2026-12-26, and health roughly doubled, while what they deal went down by a fifth to a third, so that a longer fight costs only a
little more health.

**A pack as a whole** should fall in about 3–5 seconds for a normal pack, 8–10 for a magic pack, and
15–20 for a rare with its followers. Skills that hit several at once make packs faster than the sum of
their parts, and that is meant: it is what area skills are for.

**Armor and resistances count as extra health.** Armor takes `armor / (armor + 5 × hit)` of a hit,
so the health it is worth is `(armor + 5 × hit) / (5 × hit)` times the real health. A brute with
armor 12 against Briar's hits of about 9 is worth 1.27 of its health. Multipliers stack: a magic
brute of ×3 health behind armor took about 15 seconds, which is why magic went down to ×2.

### Damage: how long it takes to die

- **One hit** without a warning takes 5–8% of E. What is warned of takes far more, see "What a warned attack takes" above.
- **Standing in an average pack** without doing anything should kill in 4–8 seconds. So a pack deals
  about E / 6 per second, shared among its members. Four grunts deal 27 per second: Briar falls in
  5.2 seconds, the Hexdealer in 3.7.
- **Damage over time from effects** comes on top. Bleeding and burning each add about a fifth to a
  third of the damage of their type.

### Trading health for damage

Within a role, health × damage per second stays about the same. A monster that hits twice as hard has
about half the health, so a glass cannon and a tank are equally worth fearing, in different ways.
