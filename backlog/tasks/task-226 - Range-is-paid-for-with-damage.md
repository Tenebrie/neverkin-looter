---
id: TASK-226
title: 'Range is paid for with damage'
status: Acceptance
assignee: []
created_date: '2026-12-29T21:52:00Z'
updated_date: '2026-12-29T22:53:00Z'
labels: []
dependencies: []
priority: high
type: feature
ordinal: 60226
workflow_history:
  - at: '2026-12-29T21:52:00Z'
    status: In Progress
  - at: '2026-12-29T22:53:00Z'
    status: Acceptance
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user, 2026-12-29: "Do we have a ranged penalty for damage? Because range is an advantage, and it should be paid for. I'd expect ranged weapons to, generally, deal a bit less damage that corresponding melee.
Although in return I'd suggest raising their range, as right now the range is pretty sad." And about a shotgun's "Shoots 6 pellets, each deals 75% less damage": "this math ain't mathing. That's what, 50% more damage for free?"

As of that day there is no such rule. By damage times speed, pistols are 0% to 10% below a sword of the same level, and shoot 9 m far, needles 7 m and decks 8.5 m, where blades reach 3 to 4 m.

**Built on the branch `rangedWeapons`,** for the user to try. A pistol deals about 83% of a sword to one enemy, guns and staves reach 13 m, and pellets share the damage. In rifts, whoever shoots loses about half as much health as with sabres.

Left to look at:

- Guardian's Fury with a tarot deck no longer grows with each attack, though its text says so, as the narrower fan counts as a line
- Natural Nuisance can burst out up to 13 m away, below the edge of the screen
- The Ballast Gun hardly pays for its range with the Dancer (102% of two sabres) and the Hexdealer (99%), and is weak for the Warden (66%)
- The Ash Spear is at 45 to 72% of two swords in attack clothes
<!-- SECTION:DESCRIPTION:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
- [ ] What range costs is in one place and holds for every weapon that shoots
- [ ] They reach further
- [ ] The pellets of a shotgun add up to its damage, and the number on the weapon is the whole of it
<!-- SECTION:PLAN:END -->
