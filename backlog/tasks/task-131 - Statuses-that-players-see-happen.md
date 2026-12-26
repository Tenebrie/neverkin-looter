---
id: TASK-131
title: 'Statuses that players see happen'
status: To Do
assignee: []
created_date: '2026-12-26T17:15:00Z'
updated_date: '2026-12-26T17:15:00Z'
labels: []
milestone: m-1
dependencies: []
priority: high
type: bug
ordinal: 58131
workflow_history:
  - at: '2026-12-26T17:15:00Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From the user's playtest of 2026-12-26, rifts 1 to 3 as a Sentinel with spell power. Reports are in `logs/reports/`, by their time.


In rifts 2 and 3 the user dealt 94% of their damage as static, in 1300 hits, and lightning struck 8 times for 86 damage of 22,400.

Causes, from the code:

- The first full bar only gives Shocked, for 4 s. The next has to fill before that ends, or it only shocks again and nothing strikes. This is what looked like static disappearing (16-55-48, 16-56-35).
- The fill goes by attack damage, 8 + 60%, so a caster fills slowest, with the weapon made for it.
- Most enemies die after 2 to 5 hits. Only 21 of 191 took 10 or more static hits.
- The fill per hit grows with attack damage, weapon included, which doubles every 10 levels while the bar stays at 100. An attack build on the baseline, with all damage static and on one target without a break, gets 0.4 strikes per second at level 1, 0.6 at 10, 1.6 at 30 and almost 6 at 50. With a staff it stays near 14% for a plain hit.
- At level 1 the first strike comes after 7 s, and a common enemy should fall in 2. On a boss nothing strikes until about level 6, as every bar takes longer than Shocked lasts.
- Even if every full bar had struck, that would have been at most about a tenth more damage, as a strike deals 50% of spell power, about as much as one plain hit. So it doesn't explain all of the low damage on bosses.
- Bosses fill it half as fast.
- Chill fills by the share of maximum health that a hit takes, and fades after 3 s, so a boss hardly ever freezes (16-49-03).
- Every buildup is gone at once when its time is up, 8 s for control and harm. Hoofboop comes back too late to refresh Stunned Buildup (16-50-17).

The user's wishes: buildups drain slowly rather than vanish, those of hard control perhaps never. The first full static bar gives a small zap on one target (17-03-56). Statuses should break out now and then on common enemies (16-16-18).
<!-- SECTION:DESCRIPTION:END -->
