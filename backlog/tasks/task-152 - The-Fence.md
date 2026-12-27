---
id: TASK-152
title: 'The Fence, a unique that sells stolen goods'
status: Done
assignee: []
created_date: '2026-12-26T23:16:00Z'
updated_date: '2026-12-27T03:11:00Z'
labels: []
dependencies: []
priority: low
type: feature
ordinal: 58152
workflow_history:
  - at: '2026-12-26T23:16:00Z'
    status: Ideas
  - at: '2026-12-26T23:26:00Z'
    status: In Progress
  - at: '2026-12-26T23:51:00Z'
    status: Acceptance
  - at: '2026-12-27T03:11:00Z'
    status: Done
---

## Description

The user's idea (2026-12-26), on top of a joke by the lead developer. A piece of fence as a two-handed weapon, with a bit of the
ground still attached. It is also a fence in the other sense, someone who sells stolen goods:

- It takes 5 by 3 cells in the bag, so one either uses it or carries a stupidly large blob around.
- Every hit pulls enemies nearby a little closer, whether one wants that or not.
- **One sells items to the weapon itself,** anywhere, also in the middle of a rift: drop one on it while it is worn. It pays scrap.
- What it was sold gives a buff, up to a number of stacks. Each hit uses one up, is stronger for it, and rains scrap.

**Agreed:** it pays 80% of what a shop does, as fences take their share, and never sells anything back. So stacks can't
be had for free, and there is a choice between scrap now and a better price in town.

**To begin with:** up to 10 stacks, and one for each item, whatever it is worth, so that junk is the best ammunition.

Built on the branch `the-fence`, where the user can try it. It asks before it takes a unique, and nothing else. Left before it goes
into `dev`: the user's choice of flavour line, its picture, `npm run numbers` and `npm run collection:pace`.

Changed after the user tried it (2026-12-27): it buys whatever is dropped on it, weapons too, and also from inside the bag, where it pays but gives no stacks. A right click on a weapon swaps it. The user: "The model is absolute art." Its picture is drawn once the graphics card is free.

Simplified by the user (2026-12-27): "Just ability to sell items right there is frankly funny enough." So it no longer pulls enemies
or gives stronger swings, and scrap no longer rains. Prices now show beside what a shop would pay.
