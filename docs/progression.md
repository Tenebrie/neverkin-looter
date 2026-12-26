# Early progression

The user's scope for MVP-2 (2026-12-22): a representative early progression over levels 1–3, with
experience, levelling up, rifts that scale and loot that is slightly overtuned. The numbers are first
guesses, to tune in play.

## The curve

The user's rule: **power doubles every 10 levels.** One function gives it for everything that scales,
`2 ^ ((level - 1) / 10)`, about 7% per level: 1 at level 1, 1.07 at 2, 1.15 at 3 and 2 at 11.

- **Monsters' health and damage** follow it by rift level.
- **Gear follows it:** affixes that give flat amounts by item level, and the flat stats of bases by the
  level at which the base begins, see `itemDesign.md`.
- **Players don't scale.** Their growth in power comes from gear, and a level gives skills.
- **Percentages, durations and distances don't scale.** They already grow with what they multiply, and
  would make power more than double.

(Decided on 2026-12-26, but not built yet: at level 1 the class and the first weapon each give half, see
`docs/balance.md`.) **Weapons carry the attack damage.** A class has 2 of its own, for bare hands, so a better weapon is a
better attack, and a quick one doesn't add a large flat amount more often. Weapons are balanced by
damage times speed, with that 2 included.

**Before levels go much past 3,** health has to move from the classes into item bases in the same way,
and perhaps spell power: gear that doubles by level 11 adds little while the class gives most of it.

## Units

The user's design. Monsters are chosen, balanced and rewarded in **units** of 1 to 100, never one by
one. A big one is a unit of its own, and a swarm is a unit of, say, 8–12, rolled when it spawns.

- **A kind says how many make a unit,** as a fixed number or a range. What fills a room counts units.
- **Units of the same rank are worth the same:** the same expected loot and the same experience, and
  about the same danger. Each member carries its share, one divided by how many spawned.
- **Chances are split by share,** so a swarm drops as much on average as one big monster.
- **What a unit drops for sure** comes from its last member to die.
- **Magic and rare belong to the unit,** so a whole swarm can be rare: one name, the same modifiers on
  all, and the health that being rare adds is split by share.
- Summoned monsters belong to no unit and give nothing.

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
- **Side rooms** each have a chest with three items at one step for every player in the rift.
- **The boss** gives every player in the rift one item. It has a 30% chance to be a unique instead, with as many affixes.
- **Mementos** are occasional in rift 1, where the boss has none, and drop as often as they used to from rift 7 on.
- **Affixes grow with item level** along the curve above, from today's numbers at level 1.
- **The gear chests in the town go away.** Everything worn comes from rifts.

## The pace of levels

The user's, 2026-12-26. The first few levels are quick, and from then on each takes the same time.

- **Level 2 comes half way through the first rift.** From level 10 on, each level takes 3 rifts of its own level.
- **In between it grows evenly,** which is the lead developer's reading: 0.8 rifts for level 3, 1.6 for level 6. Level 10 comes
  after 14.5 rifts, and every 10 levels after that take 30.
- **So a rift has to add** about 2.3% to every amount from level 10 on, as a level is worth 7%. `docs/balance.md` says how that is
  measured.

The table of experience still has its first guess, below, and ends at level 3.

## Experience and levels

- **Everyone in the rift gets the full experience** of every kill, also the dead. Dying costs none.
- **The first level is quick:** level 2 comes a few rooms into the first rift, after about 30% of it.
  Level 3 takes about 80% of a rift more, so it comes early in the second. Players' own highest is 3 for now.
- **Everyone starts with the plain weapon of their class,** so that the first drop has something to beat.
- **A level gives** a skill and a full heal, and no stats.
- **Skills:** a class starts without its last two. The one on E comes at level 2, the one on R at 3.
- **Rift level** is chosen at the riftstone, 1–10 (the user, 2026-12-24, who had it at 3 before). The Brute
  joins at 4 and the Mender at 5, who only comes with others. Above that nobody is new yet, but weapons
  have higher bases from 6 on. Beating the boss opens the next for everyone, and
  lower ones stay open. Monsters' health and damage follow the curve.
- Experience, items, discovered uniques and open rift levels are saved, see `docs/decisions.md`.
