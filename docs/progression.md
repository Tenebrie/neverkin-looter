# Early progression

The user's scope for MVP-2 (2026-12-22): a representative early progression over levels 1–3, with
experience, levelling up, rifts that scale and loot that is slightly overtuned. The numbers are first
guesses, to tune in play.

## The curve

The user's rule: **power doubles every 10 levels.** One function gives it for everything that scales,
`2 ^ ((level - 1) / 10)`, about 7% per level: 1 at level 1, 1.07 at 2, 1.15 at 3 and 2 at 11.

- **Monsters' health and damage** follow it by rift level, times what the difficulty adds, see below.
- **Gear follows it:** tiers of affixes that give flat amounts by item level, and the flat stats of bases by the
  level at which the base begins, see `itemDesign.md`.
- **Players' health** follows it by their level (the user, 2026-12-28), and what gear gives comes on top. Their damage doesn't scale: it comes from gear, and
  a level gives skills.
- **Percentages, durations and distances don't scale.** They already grow with what they multiply, and
  would make power more than double.

**Class and weapon share the first power.** A class has 5 attack damage and 10 spell power of its own, and the weapon it
starts with about 5 of each on top, a little less for a quick one. Other weapons put about 10 into one of the two. Later gear carries nearly all of it, see `docs/balance.md`.

## Units

The user's design. Monsters are chosen, balanced and rewarded in **units** of 1 to 100, never one by
one. A big one is a unit of its own, and a swarm is a unit of, say, 8–12, rolled when it spawns.

- **A kind says how many make a unit,** as a fixed number or a range. What fills a room counts units.
- **Units of the same rank are worth the same:** the same expected loot and the same experience, and
  about the same danger. Each member carries its share, one divided by how many spawned.
- **Chances are split by share,** so a swarm drops as much on average as one big monster.
- **What a unit drops for sure** comes from its last member to die, and so does all that a rare one drops.
- **Magic and rare belong to the unit,** so a whole swarm can be rare: one name, the same modifiers on
  all, and the health that being rare adds is split by share.
- Summoned monsters belong to no unit and give nothing.

## Rares by rift level

The user's, 2026-12-26: none in the first rift, now and then one in the second, and as many as there were before from
level 10 on. In between the average grows evenly, by a third of a rare per level. All of it is in `specialPacks.ts`.

- **A rift has three places for a rare:** two rooms on the way, arenas first, and a side room. Which of them has one is random.
- **Each rift has the average, rounded up or down,** so rift 2 never has two, and rift 4 always has one.
- **Where a rare is left out,** someone else takes its place: a magic pack a quarter of the time in rift 1, and more often with
  every level, or else an ordinary pack with one unit more.
- **The first rift has about three magic packs** (the user, 2026-12-26), with those that are in the places for rares. There are
  more with every level, up to about five at level 10.
- **A rift still gives about 1,000 experience,** for which ordinary units and the boss are worth more than before, and
  those with a rank less.

## Loot by rift level

The user's design, 2026-12-25: it grows gradually up to level 10, where nothing common drops any more. The
numbers between are first guesses, all in `dropTable.ts`.

| Rift | Ordinary drops: common / magic / rare / legendary | The boss's item      |
| ---- | ------------------------------------------------- | -------------------- |
| 1    | 80 / 20 / 0 / 0                                   | 3 affixes            |
| 2–3  | 70 / 30 / 0 / 0, then 60 / 38 / 2 / 0             | 4 affixes            |
| 4–5  | 50 / 46 / 4 / 0, then 42 / 50 / 8 / 0.5           | 5 affixes, legendary |
| 6–9  | 33 / 54 / 12 / 1 to 8 / 66 / 23 / 2.5             | 6 affixes            |
| 10   | 0 / 70 / 27 / 3                                   | 6 affixes            |

- **Magic find** is a step up the rarities, which special monsters and chests have: half of each rarity moves to
  the next, up to rare. In rift 1 it only goes up to magic, so that the first rare is the boss's.
- **Rares, chests and the boss have an amount of worth to drop** (the user, 2026-12-26), see `itemDesign.md`. It grows from 20 in rift 2 to 88 in
  rift 10 for a rare, and from 27 to 194 for a chest, about what they dropped before.
- **Side rooms** each have a chest with about three items at one step for every player in the rift.
- **The boss** gives every player in the rift one item. It has a 30% chance to be a unique instead, with as many affixes. Mementos fill the
  rest of its budget. An item with 3 or 5 affixes is worth less than others of its rarity, so it gives less in rifts 1, 4 and 5.
- **Mementos** are occasional in rift 1, where the boss has none, and most common from rift 7 on. Valuable ones start later.
- **Affixes roll in tiers** that open with item level along the curve above, see `itemDesign.md`.
- **The gear chests in the town go away.** Everything worn comes from rifts, shops and the gambler.

## The loot queue

The user's design, 2026-12-28: new players get dressed in their first rift, piece by piece, in what suits their class, without
more loot than before.

- **Each character has a queue of items that they get soon.** An ordinary item that drops for them comes from it with a chance of 75%, in no
  fixed order (`fromQueue` in `dropTable.ts`). It takes the place of what was rolled, so nothing is added.
- **By a budget,** its worth has to fit, and it uses up at least as much as what it replaces. What is promised to be magic stays so.
- **Never in place of** the boss's item, a unique or a memento.
- **It never looks at what someone wears or carries,** or players would undress in front of a boss.
- **It holds recipes:** a kind and its affixes. The level, tiers and rolls come when it drops. What can't drop yet at a level waits, and
  the others go on.
- **It belongs to the character** and is saved with them. Characters from before have none. Players aren't told of it, and `queue` in the game's
  terminal lists or empties it.
- **Each class starts with a set,** `firstLoot` in its file: something for every slot, and one weapon to try next to its own. Nothing in it has a condition, and tests check that
  all of it can drop in rift 1. A cervitaur has one quick pair of hooves and one plain one, as two would be too fast.

Alone, all of it has dropped before the first rift ends. `docs/balance.md` has the numbers. **Later uses** (the user), not built: the first weapon of
a new base, a reward at level 20, and a sample of what was just unlocked.

- **The first sets** (the user, 2026-12-28): clothes of one outfit, so that a new player looks dressed, and a weapon that shows off something. The Warden is a gardener with two
  swords, one of them Overgrown, for swinging both. The Hexdealer is a courier with a rare staff, static with strong fire on it, for elements. The Dancer comes from the gala with
  a foil, for fighting with one weapon.

## The pace of levels

The user's, 2026-12-28, in `levelPace.ts`. The first level comes after about ten monsters, and whoever rushes is level 10 in about 40 minutes.

- **0.12 rifts for the first level, and 2 for each from level 10 on.** In between it grows slowly at first. A rift takes 4 to 7 minutes
  without the bag and the shop.

| Level              | 2    | 3    | 4    | 5    | 6    | 7    | 8    | 9    | 10   |
| ------------------ | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| Rifts by the table | 0.12 | 0.31 | 0.63 | 1.11 | 1.79 | 2.68 | 3.83 | 5.24 | 6.93 |
| Of one's own level | 0.12 | 0.32 | 0.67 | 1.22 | 1.93 | 2.84 | 3.99 | 5.40 | 7.12 |
| As high as is open | 0.11 | 0.29 | 0.61 | 1.10 | 1.74 | 2.54 | 3.53 | 4.81 | 6.42 |

- **The table counts rifts that give what is usual.** Someone who opens one of their own level is above it before it ends, and so gets a
  little less. The last row is for someone who opens the highest rift, up to 3 above their level.
- **So a rift has to add** about 3.5% to every amount from level 10 on, as a level is worth 7%. `docs/balance.md` says how that is
  measured.

## Skipping rifts

The user's, 2026-12-28: whoever is strong enough skips rifts, and is rewarded for it.

- **Rifts are open up to 3 levels above the highest whose boss was beaten,** within the highest there is (`riftLevels.ts`). A new world has 1 to 3 open.
- **How far a rift is above one's own level makes its experience more,** and how far below it less: 5, 10, 20, 40, 60, 80 and 100% for 1 to 7 levels
  (`LevelTable.distance`). Beyond that it stays at double, and at nothing.
- **It goes by the level that each player has at that moment,** so a friend of a higher level gets less from the same monster.
- **The riftstone offers one's own level first,** or the closest to it that is open. Below each level it shows what it gives, also below those that are
  closed, and says it in words for the chosen one. In a rift it is below the level, at the top right. At the highest level it is shown nowhere, as there is
  nothing to gain.
- **Beating a boss counts for everyone,** as there is one world. Shops go by the level after the highest beaten one, and not by the highest that is open.

## Difficulty

The user's, 2026-12-28. Everything about each is in `difficulties.ts`, where another one is one more entry.

| At rift level 10, on top of the curve | Normal | Hard |
| ------------------------------------- | ------ | ---- |
| Monsters' health                      | 1.8×   | 3×   |
| Monsters' damage                      | 1×     | 1.4× |
| T1 affixes, of all five tiers         | 5%     | 10%  |

- **Both build up from 1 at level 1** by an equal factor per level, and stay the same after level 10. Nobody can build anything at level 1 yet.
- **Normal** is for players who wear whatever they find. **Hard** expects a real build.
- **Better odds for affix tiers** hold for what monsters, chests and the boss drop on Hard. Shops, gambling and crafting have the usual ones.
- **Both are available at every open level,** and beating the boss on either counts as much.

## Experience and levels

- **Everyone in the rift gets the full experience** of every kill, also the dead. Dying costs none.
- **Players' highest level is 10,** as for rifts (the user, 2026-12-26). The table follows from the pace above, as every
  rift gives about 1,000 experience.
- **Everyone starts with the plain weapon of their class,** so that the first drop has something to beat.
- **A level gives** a full heal, some a skill, and no stats. Two levels in a row share one banner, which names the skills of both.
- **Skills: every class has the same kit once it is finished** (the user, 2026-12-27), which a test holds: two each of basic, secondary, offense and
  support, one of movement and one of utility, on top of the body's dodge. Level 1 has both basics, a secondary, a
  utility and one of offense or support. Level 2 brings the other of those, level 3 the movement skill, level 4 the one for R, level 6 the
  second secondary, and level 8 the last one (the user, 2026-12-28). You Fool! is in the code and hidden from the game.
  The Warden has Stampede on R, though it is her movement skill, as it feels like an ultimate (the user, 2026-12-27). So level 3
  brings her Nature Reserve instead, and level 8 Natural Nuisance.
- **Skills that the user isn't sure about** have `isUnfinished: true` (the user, 2026-12-29). They work like all others, and stand
  in a group at the end of the skill menu, so that the categories show what a class really has. Until something takes their place,
  they count towards the kit, and they are on the bar from the start only where the class has no finished one of their category.
- **Skills have two colours by class,** rather than one by category: leaves for the Warden and amber for what costs sap, violet
  for the Hexdealer's hand and gold for her Major Arcana, silver and rose for the Dancer. A body's dodge takes those of the class.
  Each skill has a slight shade of its own, see `shadeTheme.ts`, and a test holds that no two are the same.
- **Rift level** is chosen at the riftstone next to the difficulty, 1–10, by tier (the user, 2026-12-24, who had it at 3 before). The Brute
  joins at 4 and the Mender at 5, who only comes with others. Above that nobody is new yet, but weapons
  have higher bases from 8 on. Beating a boss opens more for everyone, see above, and
  lower ones stay open. Monsters' health and damage follow the curve.
- Experience, items, the loot queue, discovered uniques and open rift levels are saved, see `docs/decisions.md`.
