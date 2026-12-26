# Balance: a budget for monsters

How to find where a monster's health and damage should land, in ball-park numbers. Everything is
measured against two numbers of the player, so that monsters follow when players grow.

## The two numbers

- **P, the player's damage per second** against one target, with their main attack and the gear they
  start with. On 2026-12-21, before levels and the changes to skills and weapons that followed, it was
  about 38 for Briar and 32 for the Hexdealer, so measure anew before relying on it: a grunt of 42 health falls in
  1.1 and 1.3 seconds. Bleeding and other effects count, because they are part of the damage.
- **E, the player's health,** with barrier and what armor takes from a typical hit. Briar has 140, the
  Hexdealer 100.

## Health: how long it should take to kill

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

## Damage: how long it takes to die

- **One hit** of fodder takes 5–8% of E, a bruiser's telegraphed hit 15–25%, a boss's largest 30–40%.
  Nothing takes more than 40% at once, which a test checks.
- **Standing in an average pack** without doing anything should kill in 4–8 seconds. So a pack deals
  about E / 6 per second, shared among its members. Four grunts deal 27 per second: Briar falls in
  5.2 seconds, the Hexdealer in 3.7.
- **Damage over time from effects** comes on top. Bleeding and burning each add about a fifth to a
  third of the damage of their type.

## Trading health for damage

Within a role, health × damage per second stays about the same. A monster that hits twice as hard has
about half the health, so a glass cannon and a tank are equally worth fearing, in different ways.

## Skills: a budget for each category

A draft by the lead developer, 2026-12-26, for the user to decide on. Everything is measured per second against one
enemy who stands still, with the gear a class starts with. **A builder is 1×.**

| Category                   | Budget                                                                                                    | Why                                          |
| -------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Basic                      | 1×                                                                                                        | It also fills the resource, in about 9 s     |
| Secondary                  | about 1.75×                                                                                               | A full resource lasts 6 to 7 s               |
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

## Next

A script could print these numbers for every monster and class, and a test could keep each monster
within its band, so that new monsters and classes are measured the same way.
