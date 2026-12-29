---
id: TASK-186
title: 'The next night shift'
status: In Progress
assignee: []
created_date: '2026-12-28T13:50:00Z'
updated_date: '2026-12-29T22:32:00Z'
labels: []
milestone: m-2
dependencies: []
priority: medium
type: chore
ordinal: 59486
workflow_history:
  - at: '2026-12-28T13:50:00Z'
    status: To Do
  - at: '2026-12-29T05:31:00Z'
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
**The night that begins on 2026-12-29.** Collected with the user in the evening, who found the plan "overall reasonable". Everything runs on the Mac, one heavy thing at a time, as the user sleeps in the room with the PC.
The order and what done means are settled when the night begins.

- [ ] What the agents still build is finished and reviewed. What the user has played and approved goes into `dev`, and all else into one branch to play in the morning
- [ ] The `breaker` on the three classes together, with lag and two players: pulling friends, Starstruck, picking up silk, gliding
- [ ] The big checks on a quiet Mac: all game tests, `npm run perf` with the new town, `npm run numbers`, `npm run danger`, and the `proofreader`
- [ ] Items on the ground (TASK-22): weapons as they are, clothes folded, in their colours. The user: "that'd be lovely"
- [ ] A prototype of Low Tide (TASK-222) on a branch: one stretch of sea floor without enemies or a timer, wet ground that mirrors the sky first, after `flats-ride-1`. The user: "I'll cut you a deal - if you make it playable
      during the grave shift - you also are allowed to play it ^^"
- [ ] The outfits at 12 (TASK-183): Stevedore's, Watchmaker's, Skater's, Conductor's and Boilermaker's, with models, after the pattern of Falconer's. They drop nowhere until rifts go above 10
- [ ] Weapon bases at 12, from ideas that the user has seen before the night, or else as proposals to choose from
- [ ] Old branches, notes and the board are tidied

Stays out: the rest of the rifts, until the user has judged the three examples. Pictures of items, and `dev` into `main`.

---

**This night, from 05:30 on 2026-12-29.** The time is checked after each part. Before 12:00 the next one may begin, after that none does. The user's PC isn't used, even if it answers,
as the user sleeps in that room: everything runs on the Mac, one heavy thing at a time.

- [x] 1. Small fixes from the design audit (TASK-212): the branch `designAudit` merged, and the six others built. Done: each has a test or a picture before and after, and `dev` passes its checks
- [x] 2. The `breaker` on everything about attacks that changed since 2026-12-28, also with lag and two players. Done: clear bugs are fixed, each with a test, and questions of design are written down
- [x] 3. Low health at the edge of the screen (TASK-211), only that one. Done: it has a slider, a test and pictures, and never flashes
- [x] 4. The big checks, once 1 to 3 are in: all game tests, `npm run perf`, `npm run numbers` with and without `--gear`, and the `proofreader`. Done: failures are fixed or written down
- [x] 5. A first look at the ocean liner (TASK-139), on the branch `liner`. Done: the design is up to date, and there are pictures of one or two rooms made of its own pieces, and of its four creatures
- [x] 6. The first outfit at 12: Falconer's, the user's favourite, on the branch `falconer`, as a pattern for the other eleven. Done: it can be worn, on every body, in one contact sheet. The two at 8 were on this
  list by mistake, as Welder's and Beekeeper's are there since 2026-12-28
- [x] 7. More looks for the picture, on the branch `serious`. Done: a contact sheet, sorted into those for every day and those for moments. They are in TASK-214
- [x] 8. Balance numbers up to level 20. Done: a table to discuss, as the numbers of new levels are a decision

Questions of design that the breaker found, for the user:

- Shots push back whoever doesn't walk by 0.15 m each, which adds up: someone who stands and shoots slowly drifts out of range. Melee attacks drift forward in the same way, if the cursor is far away
- With a rapier and a gun, the push of a shot can take the cursor past the 2.5 m from which on a heavy attack dashes instead of thrusting
- The Ballast Gun is one of the weakest weapons against groups, 72% behind the usual one, though a shotgun should be good at that. Pellets could go through enemies, spread wider, or deal more
- From about level 12 on, evasion and barrier together can cancel every small hit, for whoever is lucky with both. Should there be a limit, or is that a build to be proud of?
- Spell power deals about 60% of what attack damage does to a single enemy, at every level, see "Up to level 20" in `docs/balance.md`
- Skills with a shotgun don't say how many pellets there are, and "180% of that" for both barrels can be read as 180% for each pellet. The proofreader suggests "Shoot 6 pellets, each for 25% of 17 damage"
- Hind Kick is as fast as in the published version: it only looked slower while agents were at work on the Mac. The Dancer's Pirouette, Pas de Deux and Curtain Call take 10.6 to 11.6 ms with 162 enemies, where 10.4 is
  the limit. Whether they did before isn't known
- Pellets that land one after another, and two weapons at once, count as hits of their own. So a blast that takes a third of an enemy's health in parts doesn't break off its attack

Stays out: the new weapons, which are designed with the user. Pictures of items, as drawing them takes the PC and the user's yes. The other eleven outfits, until the user has seen Falconer's. The boss of the liner.

The user, 2026-12-28: collect what the lead developer does in one night while nobody plays. Each part is committed by itself.

How a night goes, when it ends and when to stop early is in the skill that starts it, `/grave-shift`.

Before the night, with the user:

- [x] Names, looks and stats of the 14 new outfits (TASK-183): two at 6, six at 11 and six at 16
- [ ] The new weapons at 12 and 16
- [ ] All pictures, as the PC is off at night: drawn during the day in small runs, so that the user can have it back

The night that begins on 2026-12-29, agreed with the user: check the time after each part. Before 12:00, the next one may begin, if the lead developer wants to. After that, none does.

In the night, in this order:

- [x] `main.ts` is split (TASK-176), done by day on 2026-12-28
- [x] Added 2026-12-29, before anything new, as almost every attack changed in a day: the `breaker` on steps, recoil, dashes, reeling, Guardian's Fury and pellets, also with lag and two players. Clear bugs
  are fixed, each with a test. What is a question of design waits for the user. A rapier that dashes with another weapon in the other hand is intended
- [x] All game tests, on the Mac if the PC is off, with nothing else heavy beside them
- [x] `npm run perf`, with the Mac plugged in: fire and static, pellets and larger heavy shots are new
- [x] `npm run numbers`, also with `--gear`, as the shotgun and the rapier changed
- [x] The `proofreader` on all texts that are new since 2026-12-28
- [x] Small fixes from the design audit (TASK-212). The first two change the client, so they go in before the game tests
- [x] Low health at the edge of the screen (TASK-211), with a slider, for the user to try. Only that one
- [x] A first look at the ocean liner (TASK-139), on a branch of its own, for the user to judge in the morning. `docs/longWaltz.md` is brought up to date first, as places and drawn rooms exist by now. Then the first pieces of
  the kit, one or two of its rooms made of them, and the bodies of its four creatures, standing and walking. Its boss stays out of it, and so do its details in the report. Names and taste wait for the user
- [x] The two outfits at 6 for Ferocity and Tempo, which are Welder's and Beekeeper's, from definition to picture and model, as a pattern for the others
- [ ] Models of the outfits at 12 and 16, of which Falconer's is there and the other eleven wait for the user's eye on it: a coat, a hat and a back piece of their own for each, and the rest shared in other colours
- [ ] Every outfit on all bodies in one contact sheet, for the user to look at in the morning
- [x] Balance numbers up to level 20
- [x] More looks for the whole picture, on the branch `serious` only, as the user wants to discuss them before any goes into `dev`. The user, 2026-12-29: "MOAR styles. Whatever wild ideas you have". It has `pixel`,
  `fried`, `ink`, `paint`, `print` and `film` so far. A contact sheet of all in the morning. Nothing flashes or sways, as the user gets motion sick. Ideas:
    - `glass`: a stained glass window, with lead between pieces of one colour each, lit from behind
    - `blueprint`: white lines on blue paper, as if the harbour was still being planned
    - `woodcut`: black and cream, with shade carved in lines that follow the light
    - `deep`: everything under water, with light that ripples over the floor and colours that fade with distance
    - `handheld`: four greens and large pixels, as on an old handheld console
    - `stitched`: embroidery, with a thread for every few pixels. It is called entailorment, after all
    - `heat`: a thermal camera, where only what is alive or burning glows
    - `noir`: black and white, where only the elements keep their colour
    - What they are for, the user on 2026-12-29: some that could stay on for most of the game, and some for single rifts, places, bosses or moments. `print` looks perfect for a rampage. `pixel` in several resolutions, perhaps
      for a minigame or a modifier. So the sheet sorts them into those for every day and those for moments. Nothing is built into the game before the discussion
<!-- SECTION:DESCRIPTION:END -->
