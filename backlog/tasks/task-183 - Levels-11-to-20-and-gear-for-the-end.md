---
id: TASK-183
title: 'Levels 11 to 20, and gear for the end'
status: To Do
assignee: []
created_date: '2026-12-28T13:44:00Z'
updated_date: '2026-12-29T06:27:00Z'
labels: []
milestone: m-2
dependencies: []
priority: high
type: feature
ordinal: 59483
workflow_history:
  - at: '2026-12-28T13:44:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user, 2026-12-28: MVP-4 goes up to level 20.

- **New bases at 11, 16 and 21,** after those at 1 and 6. The highest level is 20, on purpose: what drops at 21 is for the end, "so not EVERYTHING that drops is an endgame item,
  but they drop often".
- **Today's rules already do that.** 20% of items are one level above the rift and 10% two, so about 30% of rift 20 would be of level 21. A base can be worn two levels early.
- **Gear for the end is every outfit there is, grown to level 21,** so that no look is left behind and it needs no new art.

Left to do:

- Item levels up to 21 (`HIGHEST_ITEM_LEVEL`), rifts and levels up to 20.
- Outfits: two at 6 for Ferocity and Tempo, after Lineworker's and Gardener's, then six at 11 and six at 16.
- Health of players has to keep up. Measured before the change of clothes, a Warden lasted about 30% to 40% shorter at level 20 than at 10.
- At least one new place with a boss.

The new outfits, settled with the user on 2026-12-28. Falconer's is their favourite. The pictures are in `logs/concepts/2026-12-28_13-56-37-scenes`, and for those that were drawn again in
`logs/concepts/2026-12-28_14-07-55-scenes`:

| Level | Might        | Precision        | Haste       | Ferocity     | Tempo               | Tank          |
| ----- | ------------ | ---------------- | ----------- | ------------ | ------------------- | ------------- |
| 6     | there        | there            | there       | Welder's     | Beekeeper's         | there         |
| 11    | Stevedore's  | Watchmaker's     | Skater's    | Falconer's   | Conductor's         | Boilermaker's |
| 16    | Strongman's  | Fencing Master's | Smuggler's  | Lion Tamer's | Lighthouse Keeper's | Icebreaker's |

- **Icebreaker's** is less wide than in its picture (the user).
- **In the models,** Falconer's glove is much larger than in the picture, and Strongman's has bare arms.

Each has an outline of its own, as from the game's camera that is most of what one sees.

**Falconer's can be worn** on the branch `falconer`, on every body, and waits for the user's eye. It gives evasion and Ferocity. It drops nowhere, as rifts end at 10. What item level 11 still needs:

- `HIGHEST_ITEM_LEVEL`, which also limits `give`, the item workshop and the tiers of affixes, and the highest level of rifts and players
- A third tier of rewards in `collectionTable.ts`
- An end at 10 for the bases that begin at 8, or Welder's would go on dropping beside Falconer's. Only once every line has a third base, weapons too
- One plan for where bases begin: `docs/itemDesign.md`, `docs/balance.md` and the number workshop say 12, 16 and 21, and this task 11, 16 and 21

Open, with the user:

- Whether the hat may lead, as from the game's camera it is the largest shape and hides much of the mantle
- Whether an empty left hand stays in front with this glove on. It rests behind the back otherwise, and the glove with it
- An implicit. The first enemy that one hits is struck by the falcon too, or it strikes with each heavy attack and has to come back to the glove before the next

Suggested by the lead developer, not agreed:

- Those of level 21 are called Vintage, such as Vintage Bartender's Waistcoat.
<!-- SECTION:DESCRIPTION:END -->
