---
id: TASK-153
title: "The Dancer's skills get their turn"
status: Done
assignee: []
created_date: '2026-12-26T23:36:00Z'
updated_date: '2026-12-27T19:56:00Z'
labels: []
dependencies: []
priority: high
type: feature
ordinal: 58153
workflow_history:
  - at: '2026-12-26T23:36:00Z'
    status: Ideas
  - at: '2026-12-27T06:45:00Z'
    status: In Progress
  - at: '2026-12-27T06:54:00Z'
    status: Acceptance
  - at: '2026-12-27T19:56:00Z'
    status: Done
---

## Description

The user asked for this on the night of 2026-12-27: bring her up to the other two classes, in balance, skills and everything.
Built on the branch `dancer`, which also has everything of `shaken-cans`. The design is in `docs/moire.md`.

- What she spends is a ribbon that is out. Basic skills send them out, and secondary ones call them home.
- New: Chassé (basic), Heartstrings and Fan Dance (secondary), Costume Change (support).
- Changed: Stitch is a utility skill on 1 with three charges, Pas de Deux heals and deals little, every third lash ties two ribbons,
  Pirouette deals more and has a cooldown of 8 s, and ribbons stay out for 10 s.
- Her silk is pearl again while she deals physical damage, with steel only where she cuts.
- The simulated players count her now, and she is close to the curve at level 1 and to the Sentinel later.

For the user to judge: whether filling up by undressing feels good, and both ways to play her, bare or dressed. The new skills
have sounds of older ones.

Known and left:

- Chassé, like every dash, also works while Immobilized or Slowed. No monster gives players either of them yet.
- Someone who has chosen their skills before may still have Stitch on the right button, and then has to place Heartstrings themselves.
- Frame times of Chassé, Fan Dance and Costume Change aren't measured, as `npm run perf` only uses what is on the bar. Heartstrings was
  only measured without ribbons out.
- Since the evening of 2026-12-27 `dancer` also has: ribbons that swing with her arm and take the element's colours, bodies that come
  apart when they die, stands under Doorbusters, and shops that only loved clothes make better. The bodies' shader changed for that, so run
  `npm run perf` before it goes into `dev`.
- Chassé and Fan Dance don't bend like the lashes yet.
