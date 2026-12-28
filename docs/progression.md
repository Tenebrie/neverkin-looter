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
- **Players don't scale.** Their growth in power comes from gear, and a level gives skills.
- **Percentages, durations and distances don't scale.** They already grow with what they multiply, and
  would make power more than double.

**Class and weapon share the first power.** A class has 5 attack damage and 10 spell power of its own, and the weapon it
starts with about 5 of each on top, a little less for a quick one. Other weapons put about 10 into one of the two. Later gear carries nearly all of it, see `docs/balance.md`.

**Now that levels go to 10,** health has to move from the classes into item bases in the same way:
gear that doubles by level 11 adds little while the class gives most of it.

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

## The pace of levels

The user's, 2026-12-26. The first few levels are quick, and from then on each takes the same time.

- **Level 2 comes a third of the way through the first rift, and every skill of a class is open after two** (level 5). It took nearly four, and an hour, which the user found too slow (2026-12-28). From level 10 on, each level takes 3 rifts of its own level.
- **In between it grows evenly,** which is the lead developer's reading: 0.8 rifts for level 3, 1.6 for level 6. Level 10 comes
  after 14.5 rifts, and every 10 levels after that take 30.
- **So a rift has to add** about 2.3% to every amount from level 10 on, as a level is worth 7%. `docs/balance.md` says how that is
  measured.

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
- **Both are available at every open level,** and beating the boss on either opens the next.

## Experience and levels

- **Everyone in the rift gets the full experience** of every kill, also the dead. Dying costs none.
- **Players' highest level is 10,** as for rifts (the user, 2026-12-26). The table follows from the pace above, as every
  rift gives about 1,000 experience.
- **Everyone starts with the plain weapon of their class,** so that the first drop has something to beat.
- **A level gives** a skill and a full heal, and no stats.
- **Skills: every class has the same kit** (the user, 2026-12-27), which a test holds: two each of basic, secondary, offense and
  support, one of movement and one of utility, on top of the body's dodge. Level 1 has both basics, a secondary, a
  utility and one of offense or support. Level 2 brings the other of those and the movement skill, level 3 the one for R, level 4 the
  second secondary, and level 5 the last one. You Fool! is in the code and hidden from the game.
  The Warden has Stampede on R, though it is her movement skill, as it feels like an ultimate (the user, 2026-12-27). So level 2
  brings her Nature Reserve instead, and level 5 Natural Nuisance.
- **Skills have two colours by class,** rather than one by category: leaves for the Warden and amber for what costs sap, violet
  for the Hexdealer's hand and gold for her Major Arcana, silver and rose for the Dancer. A body's dodge takes those of the class.
  Each skill has a slight shade of its own, see `shadeTheme.ts`, and a test holds that no two are the same.
- **Rift level** is chosen at the riftstone next to the difficulty, 1–10, by tier (the user, 2026-12-24, who had it at 3 before). The Brute
  joins at 4 and the Mender at 5, who only comes with others. Above that nobody is new yet, but weapons
  have higher bases from 6 on. Beating the boss opens the next for everyone, and
  lower ones stay open. Monsters' health and damage follow the curve.
- Experience, items, discovered uniques and open rift levels are saved, see `docs/decisions.md`.
