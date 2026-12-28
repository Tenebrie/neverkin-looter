---
id: TASK-197
title: What keeps players alive
status: Acceptance
assignee: []
created_date: '2026-12-28T17:34:00Z'
updated_date: '2026-12-28T20:03:00Z'
labels: []
milestone: m-2
dependencies: []
priority: high
type: feature
ordinal: 60197
workflow_history:
  - at: '2026-12-28T17:34:00Z'
    status: Ideas
  - at: '2026-12-28T18:03:00Z'
    status: In Progress
  - at: '2026-12-28T20:03:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user, 2026-12-28: survivability on items was mostly a placeholder and was never designed, unlike damage. Rather than patching the difficulty, design the items. The user is collecting their thoughts.

**The user's strategy, 2026-12-28:**

- **Monsters aim.** They may turn while they attack, so a volley follows its target, and what warns of itself turns to face whoever steps away. Slowly: about 20 degrees a second, and other amounts for single skills where needed.
- **Health by level.** Someone naked, at any level, survives one attack of any enemy but a boss from full health. One use of a skill counts, so all of a volley.
- **A `gym` command** for the terminal: a small place with all monsters of one tileset, a pack at a time. A pack wakes when hit, comes back at once when all of it is dead, and stops when the player leaves its enclosure.
- **Health affixes** go by the same tiers as the secondary stats: one tier early, more soon, and amounts along the curve.
- **Physical and kinetic resistance** on items, separate from the elemental ones, as most enemies deal these. **Fortitude**, the damage that each percent holds, becomes a stat to stack. That is the way to stand and take it. A threshold below which hits do nothing may come much later, for the tankiest.
- **Evasion charges** rather than a chance to dodge: a hit uses one up and is weakened by a fixed amount. Items give more charges, stronger ones, a faster recharge, and a threshold below which hits don't use one. Good against big hits, weak against small ones. Open: fixed or a share, and whether big hits use two or three.
- **Barrier** is generated all the time and also fades by a share of itself, so that it settles where both are equal, and the first points come back fastest. No pause after hits.
- Path of Exile 2 is a good example of layers that each get a second trick later. Only as another game's experience.

**Settled with the user on 2026-12-28:**

- A hit uses as many evasion charges as it needs, each of a fixed amount, and wastes what is left of the last one. One charge for any hit would be too strong against big ones.
- "When your barrier breaks" goes, as a barrier that is generated all the time breaks all the time. Its supporting version could share barrier at once with an ally who has none, or is on low health.
- Health grows with level exactly as the damage of monsters does, so 100 at level 1, 187 at level 10 and 373 at level 20 (lead developer).
- First the gym, aiming and health by level. Then resistances with Fortitude, evasion and barrier, one at a time.

**The items, settled with the user on 2026-12-28.** Numbers are first guesses, for the gym.

- **Evasion is a third shield for clothes,** next to armor and barrier: how much damage each charge takes off a hit. The Courier's switches to it, and later the Skater's and the Falconer's have it. Whoever has any has 2 charges. They come back one after another, one every 4 s, also during a fight. It works before all other shields. A whole outfit of the first levels gives about 15.
- **A hit that is evaded completely never touched them:** no status, no stagger. One that gets through in part builds up its status in part. The same goes for resistances: half of a hit resisted is half of the buildup.
- **Healthy** also on belts and hats. **Sturdy**, **Humming** (more barrier) and the new **Slippery** (stronger charges) are one family, on chest, legs and back.
- **Padded** (physical resistance) and **Cushioned** (kinetic) are a family of their own, apart from the elemental ones: chest, legs, back, gloves, hat. **Stubborn** gives Fortitude: chest, belt, legs.
- **Nimble**, one more charge: boots, hooves. **Springy**, charges come back faster: boots, hooves, belt. **Unbothered**, hits below an amount use no charge: hat, gloves.
- **Sealed**, the barrier fades more slowly: belt, chest. It takes the place of Quickcharge, which goes.
- **Sharing** gives an ally without barrier some of one's own at once. **Retorting** deals a quarter of what the barrier absorbs as force to whoever hit. The user agreed to the set as a whole.
- An idea of the user for a unique chest piece: evasion charges come back independently of each other.

All of it is in `dev` since 2026-12-28 and waits for the user's playtest. The Dredger's gets 20 armor and 25 health, as armor came out weakest.

What is known, on the branch `weapon-skills`:

- In rift 10, monsters hit 1.87 times as hard as in rift 1. Levels give no health, so all of it has to come from items. Simulated players get from 100 to between 131 and 159.
- Armor is on most clothes and works against small hits: 33 of it turn a hit of 10 into 6, and one of 40 into 34. Since TASK-190, the danger comes from big ones.
- The health affix only rolls on chest, legs and back.
- Barrier, resistances, vampirism, health for kills and thorns exist, without anyone having decided what each is for.
- On Hard in rift 10, a single hit takes up to 131% of the health of a simulated Hexdealer. The difficulty stays as it is (the user).

Suggested by the lead developer, not agreed: armor against many small hits, barrier against a hit now and then, and health against big ones, as a base stat of every piece of clothing. A few affixes that answer big hits.
<!-- SECTION:DESCRIPTION:END -->
