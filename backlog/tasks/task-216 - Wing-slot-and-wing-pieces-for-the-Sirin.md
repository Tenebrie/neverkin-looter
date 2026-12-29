---
id: TASK-216
title: 'Wing slot and wing pieces for the Sirin'
status: To Do
assignee: []
created_date: '2026-12-29T19:10:00Z'
updated_date: '2026-12-29T19:10:00Z'
labels: []
dependencies: []
priority: medium
type: feature
ordinal: 60216
workflow_history:
  - at: '2026-12-29T19:10:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user, 2026-12-29: give the Sirin a slot for their wings, and add a piece for the wings to every outfit that exists. It is to them what the back is to a deer.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
- A slot `wings` in `avianBody.ts`, and `wings` among what can be worn, with a size, a shape and a place on the character sheet.
- Its stats: barding shares those of the legs, see `defineOutfit.ts`. Decide with the user what wings do instead, as a Sirin wears legs as well, and whether they then have more than a human does.
- A piece for each of the 13 outfits: Bartender's, Beekeeper's, Courier's, Diver's, Dredger's, Falconer's, gala, Gardener's, Lineworker's, Stargazer's, Stormchaser's, Tidewarden's and Welder's. Names and ideas
  first, for the user, then models and pictures.
- Models that follow the wings, folded and spread, and don't cut through clothes, tails or what is worn on the back.
- They drop, and count towards the collection and implicits of outfits. Look at what humans and deer do with them, as with hoof covers. Run `npm run collection:pace`.
- First loot for the Sirin of each class, and characters that exist already.
<!-- SECTION:PLAN:END -->
