---
id: TASK-154
title: 'Every effect at the level of the elements'
status: Done
assignee: []
created_date: '2026-12-26T23:41:00Z'
updated_date: '2026-12-27T22:37:00Z'
labels: []
dependencies: [TASK-146]
priority: medium
type: feature
ordinal: 58154
workflow_history:
  - at: '2026-12-26T23:41:00Z'
    status: In Progress
  - at: '2026-12-27T05:48:00Z'
    status: Acceptance
  - at: '2026-12-27T22:37:00Z'
    status: Done
---

## Description

The user about the looks of elements (2026-12-26): "This vibe for all effects in the game pls!" What makes them work: each is a
material that behaves in its own way, what it leaves behind stays in the world and ages there, and nothing pops in or out.

1. **Statuses on enemies,** which "still use the old clipartish style": ignited, chilled, frozen, shocked, bleeding, poisoned and the like.
2. **Everything else that still looks solid or simple,** starting with what players see most, such as Pinning Spear, whose head is a plain
   arrow. A list with pictures comes first, for the user to choose from.

Done so far: the sides of Guardian's Fury fade instead of ending in straight lines.

Accepted ("This is perfect in every way"): the Hexdealer's flying cards leave starlight behind, and those thrown at a place fly in
arcs of their own. Trails can follow any curve since then.

Accepted and in `dev` ("amazing fixes, everything's perfect"):
- **All nine elements** (TASK-146), with smoother lightning and cold. `element force` in the terminal shows everything as one of them.
- **Statuses:** embers, frost, veins or blood on the body itself, a block of ice that breaks, arcs, and new marks for dazed and stunned.
  Open: some impaled spears hang in the air when a brute bends down, and a block of ice may be too large on a boss.
- **The World, House of Cards and Leech Bomb:** lights that spiral into the middle and leave starlight.
- **Everything thrown as an orb,** such as Sapflow and what monsters spit: its trail stays in the air where it flew.
- **Pinning Spear:** a spear of light, with a bramble growing where it flew.
- **The ground slam:** chunks of stone and dirt, dust, and many small pieces of its element that fizzle out in the air. Fire rises, others
  sink or fly straight on. The third shot of Aerial Volley does the same in the air, without the ground.
- **Lightning from the sky:** two bolts, one after the other, which cool from white over yellow to nothing.
- **Natural Nuisance and Nature Reserve:** thorny brambles that burst out or grow into a hedge, and wither into leaves.

The user after trying it (2026-12-27): "Goshdarn it's so good." New static is "perfecto", Pinning Spear "exactly how I'd envisioned it",
Nature Reserve "perfect". Their notes are done, for them to look at again: statuses fade all the way, shots no longer sink as they set
off, the spear's bramble goes sooner, the last punches of Hoofboxing play out, and our own areas on the ground fade.

Next: the circle that Sapflow leaves on the ground, the ring under every hit, and Briar's leap and hooves.

**An idea for later:** the chunks of a slam match the floor, such as splinters on the docks and tiles in Wetfield. The user is fine with
stone and dirt everywhere for now.

Accepted and in `dev` ("softer-ground accepted"): the ring under hits and explosions, Sapflow's pool, deaths, Briar's leap and her
hooves.

On the branch `shaken-cans`, waiting for the user to try it: what shows how rares and their guards are special, shields, monsters'
claws, the circle while something charges, levelling up, finding something new, travel, and the flourish of the Hexdealer. Marks fade
out instead of vanishing, and no glow is cut off by the ground any more.

Not redone, for the user to judge: the card over whoever is judged, quills, the threads of Leech Bomb and all of the Dancer's.

Closed on 2026-12-27: accepted by the user with everything but Wetfield. What was not redone waits for a wish.
