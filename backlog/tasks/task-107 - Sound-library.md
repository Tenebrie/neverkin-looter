---
id: TASK-107
title: 'Sound library'
status: Acceptance
assignee: []
created_date: '2026-12-24T21:50:00Z'
updated_date: '2026-12-24T22:09:00Z'
labels: []
milestone: m-1
dependencies: []
priority: high
type: feature
ordinal: 58107
workflow_history:
  - at: '2026-12-24T21:50:00Z'
    status: In Progress
  - at: '2026-12-24T22:09:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's idea (2026-12-24): agree on a set of generic sounds, such as a swing, a hit and a slam, by what strikes, such as something blunt, a blade or a gun. New skills reuse them, and unique sounds are added on top where needed. A page plays them in different situations and lets them be adjusted.

The first version waits for the user's playtest, on the branch `briar-skills`:

- Every strike has a moment (swing, hit, slam) and a material (blade, point, blunt, hoof, shot, magic). The weapon says its material, and a skill may say another, as Hoofboxing and Hind Kick do.
- What has no sounds of its own yet falls back to a more general one, so that a new weapon is never silent.
- The page `/sounds` plays them as the game does: once, as a combo, as a flurry, into a crowd. It changes no source files. What the user sends becomes a folder in `logs/`, as with the item workshop.

Left to do: 14 of the 18 cells borrow their sounds, among them all of blade and point. They need sounds of their own, and hooves on metal need more than two.
<!-- SECTION:DESCRIPTION:END -->
