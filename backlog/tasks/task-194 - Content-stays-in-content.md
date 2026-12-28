---
id: TASK-194
title: Content stays in content
status: Done
assignee: []
created_date: '2026-12-28T16:49:00Z'
updated_date: '2026-12-28T18:13:00Z'
labels: []
milestone: m-2
dependencies: []
priority: high
type: enhancement
ordinal: 60194
workflow_history:
  - at: '2026-12-28T16:49:00Z'
    status: To Do
  - at: '2026-12-28T17:36:00Z'
    status: In Progress
  - at: '2026-12-28T18:13:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Agreed with the user on 2026-12-28, as one refactoring. A new skill, unique or affix shouldn't have to touch the engine or the renderer. After the branches for `weapon-skills` have landed, and before the Dancer's weapon skills and the talents.

**Whatever belongs to one thing lives with it.** A thing with parts of its own gets a folder: a skill with its effect, a unique with its affixes, form and model. What needs one file stays one file, and what several share stays together.

- An effect knows its skill, never the other way round, as skills also run on the server, which must not load Three.js. The client has a list of effects by the name of the skill. Lint keeps skills from importing effects.
- A skill says `cast: 'custom'` for an effect of its own (the user). If there is none, the client refuses to start, and a test fails before that.
- Names of effects that belong to one skill leave `src/sim/vfx.ts`, such as `chasse`, `fanDance` and `pirouette`.
- High Horse's affixes are in `affixes/saddled.ts` today, and the Honse Mask is spread over an item, affixes, a form and a look.

**One list of moments for all content.** Today, items and affixes have `react`, buffs `onHit` and `update`, and monsters `onHurt` and `onStrike`, each with a context of their own. Instead, all of them react to the same moments, by the same names and with the same tools, and talents will too.

- Nobody subscribes. Whatever someone wears, has on them or is listens for as long as that is so. So there is nothing to save or to forget, and the order is always the same.
- Uniques don't touch the engine at all (the user).
- `AffixEffects.forRider`, which only High Horse uses, could become a buff that the saddle gives its rider.
- Riding stays in the engine. The user plans to make it a core mechanic, and will say more.
- Vampirism stays a stat, as it is general enough (the user).

Skill definitions keep their shape. Fights play out exactly as before, which `npm run fights` shows.

Built on 2026-12-28. Left as they were: `forRider`, until riding is designed, and effects that fly or are explosions, which `'custom'` can't be yet.
<!-- SECTION:DESCRIPTION:END -->
