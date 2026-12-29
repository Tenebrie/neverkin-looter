---
id: TASK-218
title: 'A flurry, a twirl and ropes for the Dancer'
status: In Progress
assignee: []
created_date: '2026-12-29T20:28:00Z'
updated_date: '2026-12-29T20:28:00Z'
labels: []
dependencies: []
priority: medium
type: feature
ordinal: 60218
workflow_history:
  - at: '2026-12-29T20:28:00Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The basic loop of the Dancer and the Hexdealer, settled with the user on 2026-12-29, on the branch `classLoops`, with `newClicks` as the copy that they try. The ribbons on her dress are mana, and those on enemies are ropes.

**The Hexdealer** waits for the user's own pass over her skills. Until then her numbers stay. In `npm run numbers` of 2026-12-29 she deals about 20% less at level 11 than before her new skills, which may be the simulated player rather than her.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
- [x] Dancer's left click, Allegro: light, light, a flurry of three, which winds ribbons home. The user: "Looking good!"
- [x] Dancer's right click, Fouetté: a twirl that spends a ribbon each turn. The user: "like the best ability yet visually", because of how smooth it is
- [ ] Hexdealer's left click: a heavy strike infused with her next card. Three cards at once felt "off-putting"
- [ ] Curtain Call binds everyone around her, and Encore yanks all who are bound over to her
- [ ] Pirouette in a spiral, and Flounce, a lash of cloth that pushes with ranged weapons and pulls with others
- [ ] Ribbons that she spends fall as small balls of silk, which she picks up by walking over them. The user: "So her resource becomes quick to spend and quick to regain, and it rewards movement. The pattern of how they fall can become a thing to build around. 'Your Silk/Ribbons fall towards your cursor', for example."
- [ ] The server moves a player at the speed that their client had heard of, so that both agree. Agreed with the user on 2026-12-29, on the branch `heardPace`
- [ ] Glissade: "good feel. We keep it", but its ribbon is only to look at and takes nothing off the dress
- [ ] Stitch binds an enemy to the ground, on a leash. The ribbon comes back when they die, when time is up, or when she is a screen away: "less of a spend and more of an investment"
- [ ] Curtain Call also tosses all worn ribbons into a pattern, one for each number of them. "What if the enemies are bound, and the ribbon deployment is an area HEAL? While the ribbon return is an area DAMAGE?"
- [ ] Flounce has two charges, the second mirrored, "just to do slap-slap!", and is her utility skill
- [ ] Costume Change restores all ribbons at once, changes the dress, removes all conditions from her, and heals her and allies
- [ ] Pas de Deux: a needle on a ribbon, tossed at the ground or a friend. Again, and she flies to it. While a friend is linked, whatever she pulls with pulls them as well. The user's, out of the lead developer's "Take My Hand"
- [ ] Which skills leave her kit
<!-- SECTION:PLAN:END -->
