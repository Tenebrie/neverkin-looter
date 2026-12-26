---
id: TASK-141
title: 'Enemies take turns'
status: Done
assignee: []
created_date: '2026-12-26T19:26:00Z'
updated_date: '2026-12-26T21:06:00Z'
labels: []
milestone: m-1
dependencies: []
priority: high
type: feature
ordinal: 58141
workflow_history:
  - at: '2026-12-26T19:26:00Z'
    status: To Do
  - at: '2026-12-26T19:50:00Z'
    status: In Progress
  - at: '2026-12-26T20:06:00Z'
    status: Acceptance
  - at: '2026-12-26T21:06:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's idea (2026-12-26), the "Jackie Chan fight system": in films, those who attack agree on who goes next. Today everyone in a room attacks at once, and pulled enemies keep shooting through a boss fight.

The user's design:

- Enemies share an allowance of attacks for each player, which refills over time. Two players have one each.
- They bid for the next attack. Bigger attacks cost more.
- Who hasn't attacked for a while bids better, and may try another attack, so that nobody stays at the back forever.
- A hundred rats all charge, but one after another: the damage is spread out, and they keep coming.

Measured before it, on a player with 100 health and no defences who stands still:

| Enemies | Most damage in one second | Per second over 20 s |
| --- | --- | --- |
| 3 grunts | 18 | 14 |
| 10 grunts | 60 | 47 |
| 4 quill rats | 40 | 18 |
| 10 quill rats | 100 | 45 |
| 10 spitters | 73 | 27 |
| 40 swarm rats | 48 | 24 |

Proposed by the lead developer, to be agreed on:

- An attack's price is what it would deal, as a share of the health of a typical player at that level. So the allowance is damage offered per second, and new monsters need no numbers of their own.
- Price and bid are two things. The bid is how long someone has waited and how well they stand. If the winner's attack is too expensive, everyone waits until there is enough for it, or cheap attacks would always use it up first.
- Killing or stunning someone in the middle of an attack gives nothing back, so that it still makes the fight easier.
- The allowance grows a little with the crowd, so that pulling everything stays more dangerous.
- A boss always gets its attacks, and pays for them, so the others attack in its pauses.
- Those who wait circle, change places and feint.
- It starts low as a fight begins, and enemies turn around one after another.

The user calls it the auction system. It is being built on the branch `enemy-auction`, as an experiment (2026-12-26).

Built on `enemy-auction`, and waits for the user to try it. `game auction off` turns it off. In the same measurement, ten quill rats now deal at most 35 in one second, and ten grunts 36. Left: explosions on death and the lightning of some elites don't take turns, and nobody tries another attack after a long wait.

The user accepted it (2026-12-26), and it is in `dev`.
<!-- SECTION:DESCRIPTION:END -->
