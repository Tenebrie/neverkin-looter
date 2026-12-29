---
id: TASK-227
title: 'Computers that lend their power'
status: In Progress
assignee: []
created_date: '2026-12-29T23:26:00Z'
updated_date: '2026-12-29T23:26:00Z'
labels: []
dependencies: []
priority: high
type: chore
ordinal: 60227
workflow_history:
  - at: '2026-12-29T23:26:00Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Checks and game tests are what everyone waits for. The user's idea, 2026-12-29: a script on another computer opens it for our jobs for as long as it runs, shows what they do, and closes after the running ones on Ctrl+C.

- [x] `scripts/lendComputer.sh`, which the user runs on an M1 Mac. Its first full check took 1 min 55 s
- [ ] `npm run remote` takes whichever computer is free, and starts a job again elsewhere if one vanishes
- [ ] The user's PC joins in the same way, also without its graphics card, for when they play
- [ ] The key gets there without anybody typing it

Then it becomes a project of its own for the whole house: "turn this program into our swarm manager of sorts - then we just run all the machines, slap the swarm manager, and whoever needs it, uses it." It stays in the home network.

- [ ] It knows nothing of this game. Each project says in a small file how it gets ready and what is heavy
- [ ] Several people can use one computer, in turns, without seeing each other's files
- [ ] A skill, so that any Claude in the house can use it
- [ ] It leaves enough memory for the models that another program holds on the M1

Only for jobs that begin and end, such as the Godot tests of the user's partner. Models that keep running stay outside of it (the user).
<!-- SECTION:DESCRIPTION:END -->
