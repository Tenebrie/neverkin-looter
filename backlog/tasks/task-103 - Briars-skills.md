---
id: TASK-103
title: 'Briar’s skills'
status: Done
assignee: []
created_date: '2026-12-24T16:57:00Z'
updated_date: '2026-12-27T20:21:00Z'
labels: []
milestone: m-1
dependencies:
  - TASK-102
priority: high
type: feature
ordinal: 58500
workflow_history:
  - at: '2026-12-24T16:57:00Z'
    status: Ideas
  - at: '2026-12-24T17:26:00Z'
    status: Acceptance
  - at: '2026-12-25T15:55:00Z'
    status: In Progress
  - at: '2026-12-27T20:21:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's ideas for the Sentinel, whose canonical name is Briar, from 2026-12-24. A first version waits for the user's playtest on the branch `briar-skills`. The descriptions are functional rather than copy text, and the names aren't final. What is in [brackets] needs a good synonym.

"Strongly" is about 100% of the stat, "weakly" about 50% or less, and without a modifier it is in between, around 70 to 80. What isn't damage scales accordingly.

### Builders

Generally lower damage and scaling than the other skills. Their primary job is to generate resource and set up the enemy for other skills.

**Aerial Slam / Aerial [Shot].** Perform a quick three-strike combo with your current weapon, with the third attack being stronger and having a larger area. Each hit restores 1 sap, last hit restores 3. The third hit in melee is a slower ground slam that knocks the enemies up. In ranged: up and knockback. The enemies resist the air component on repeated applications, see Resistance below. The damage scales with AD and weakly with SP. The resource generation scales very weakly with SP.

**Hoofboop.** Briar rears up and boxes the closest enemy with her front hooves, quickly and one at a time. Each spear stuck in them is driven deeper, for more damage and 1 more sap.

### Spenders

**Guardian's Fury.** Hold the button to continuously slash the enemies in front of you, dealing damage to all enemies and spending sap to maintain it. Starting at 5 sap per slash, it increases by 1 for each slash, but the area of the attack is also a percentage more for each next slash. The damage in the whole area scales with AD and weakly with SP, the range bonus weakly with SP. The far edge of the slice (narrow edge) has a damage bonus that scales strongly with SP.

**Pinning Spear.** Toss an ethereal spear at the enemy. Basically good as it is now, but it can be a resource spender and doesn't need charges or a cooldown. Scales strongly with SP, and also strongly with AD if the weapon is a spear. 10 sap per toss.

**Natural Nuisance.** A ranged cast that summons roots covered in thorns under the enemy. Small area, which scales with SP. Damage scales strongly with the thorns value (the stat that deals damage to the attacker on hit) and normally with SP. In addition to the normal status application, adds flat bleed application that scales with AD.

### From the talk afterwards

The user's answers, 2026-12-24:

- **Pinning Spear** either pins only airborne enemies, with Immobilized dropped for now, or Pinned becomes a stacking buff for spears that are stuck in the enemy, shown as little spears, which other skills can play with and extract.
- **Natural Nuisance** is a single hit, not a zone.
- **A thorn zone** becomes a utility skill of its own: enemies in it take Briar's thorns damage when they hit any ally. This began as the lead developer's idea for Natural Nuisance.
- **Blocking** isn't one of the two builders, as one would press it and hope to be hit, like Parry in Path of Exile.
- **Resistance:** what takes away control completely, such as being frozen or stunned, gives a temporary resistance to that type, which fades smoothly. It can be applied again through it, but it is harder, and harder again. Other statuses are marked case by case.
- **Passive sap** stays, at 1 or 2 per second instead of 5, or becomes a talent.
- **Nature Reserve** is the name of the thorn zone.
- **Hydration Station** is the user's name for another utility skill to go with it. What it does is open, perhaps healing or sap.

### What the first version decided

- Impaled is the stack of spears, up to 5. Pinned is only for airborne enemies. Hind Kick kicks all spears out, for damage each.
- Passive sap is 1 per second. A builder gives sap once per attack, however many enemies it hits.
- The lead developer chose the costs that the user didn't name: 15 sap for Natural Nuisance, 25 sap and a 12 s cooldown for Nature Reserve.
- Nothing is balanced yet, and which skills are on the bar is up to the player.

### After the first playtest

The user's feedback, 2026-12-24, all of it built and waiting for the next playtest on the same branch:

- **Aerial Slam** gives 5 sap per hit, and 10 for the third. Its effect comes out of the weapon in her hand.
- **Hoofboxing** is what Hoofboop was: a channel with many hits, during which she stands still and is slow.
- **Hoofboop** is a single kick that stuns, with a cooldown. Its numbers are the lead developer's.
- **Taps** go to whatever the pointer was on, wherever it goes afterwards. This holds for every class.
- **The skill menu,** with K or from the pause menu: skills are dragged into 7 slots, with room for 9. The game pauses while it is open.

### Added on the branch on 2026-12-25

These wait for the same playtest.

- Guardian's Fury costs 5 sap for every slash, and its light follows the blade.
- With a melee and a ranged weapon, Aerial Slam and Aerial Volley take turns.
- Might is back, with affixes against statuses, for low and full health, and four that stretch words such as "recently".
- Brimming keeps a part of excess buildup, which shows with a lock while it waits.
- Low health begins at 35% instead of 50%.
- Shops have more goods, and pages for what was sold. New commands: `drop` and `restock`. The workshops are `itemworkshop` and `soundworkshop`.
- `tune sound.room` tries a reverb, which is off by default.
- Nail Gun and Bolt Thrower, the first weapons that are all kinetic. They share the Flare Pistol's model for now.
- Against poisoned enemies can't roll on weapons until one of them deals nature damage.
- Affixes read "+9 Healing Power", or "Gain 20 Precision against Airborne enemies" with a condition. They have no full stops, and what was rolled is lit.
- One keyword per type: "Weak Static Alignment", "Can have Static modifiers", and "Bleeding Buildup" after the status. Wounded is now called Bleeding.
- Rolled stats are halved, and Brimming keeps less.
- Affixes are listed in the order of the character sheet, which always lists Might and the like. A weapon's bar counts its alignment affixes.
- Armor while stationary can't roll on weapons.
- Every hoof and foot is heard as it comes down, instead of one sound every few steps. On the spot they are softer.
### Categories

The user's design, 2026-12-25. Every skill of every class has one, and the skill menu lists them by it.

| Category | What for | Usual key | Briar's |
| --- | --- | --- | --- |
| Basic | Builds up the resource | LMB | Aerial Slam, Hoofboxing |
| Secondary | Spends it, without a cooldown that matters | RMB | Pinning Spear, Guardian's Fury, Natural Nuisance, Stampede |
| Offense | Damage with a cooldown | Q | Hind Kick |
| Support | Heals or protects | E | Sapflow, Nature Reserve |
| Movement | Dodges | Space | Leap |
| Utility | Anything else | 1 | Hoofboop |

- R has no category. Stampede stays there for now.
- Each category has a colour of Briar's, also in the skills' effects, see `forestLook.ts`. The other classes keep their colours for now.

### Balance

The lead developer's first pass, 2026-12-26, by the draft budget in `docs/balance.md`. Measured with the starting spear against
targets that stand still, per second against one enemy and five. It waits for the user's playtest.

| Skill | One | Five | Sap per second |
| --- | --- | --- | --- |
| Aerial Slam | 36 | 137 | +10.5 |
| Hoofboxing | 42, or 68 with 5 spears | same | +9.5, or +17 |
| Pinning Spear | 62 | 180 | -15 |
| Guardian's Fury | 67 | 349 | -13 |
| Natural Nuisance | 57 | 280 | -17 |

- Builders deal a quarter less than before, and spenders a little more. Natural Nuisance costs 10 sap instead of 15.
- Hind Kick deals about 50 a kick, and 200 with 5 spears. It was 26 and 110.
- Tearing loose someone who was Pinned doubles a kick, as before.
<!-- SECTION:DESCRIPTION:END -->
