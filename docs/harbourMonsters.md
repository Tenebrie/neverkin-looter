# The monsters of the drowned harbour

The designs, and what holds for any new monster. The user has seen these designs and loves them (2026-12-22), so
keep each idea as it is, and decide the rest.

| Kind          | Model file           | What it is                                                                                                                                                            | What its attack shows                                                                          |
| ------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Grunt         | `dockworkerModel.ts` | A hunched dockworker, one arm overgrown into a cargo hook.                                                                                                            | `swipe`: the hook goes up before it swings.                                                    |
| Brute         | `bruteModel.ts`      | Ballast: a huge worker grown into boiler plates. Plates fall off as it loses health.                                                                                  | `smash`: both arms up, then down.                                                              |
| Spitter       | `spitterModel.ts`    | A pufferfish on legs.                                                                                                                                                 | `spit`: it swells up, spines out, then deflates as it spits.                                   |
| Ember Spitter | `spitterModel.ts`    | One that swallowed a ship's stove: the same fish, with a little stove door and chimney.                                                                               | `spit`: the belly glows brighter before the shot.                                              |
| Mender        | `menderModel.ts`     | A bell buoy on crab legs.                                                                                                                                             | `spit`: its bell rings when it helps the others.                                               |
| Rimeling      | `rimelingModel.ts`   | Cold deep water standing up, with a fish frozen inside.                                                                                                               | `swipe`: an arm of water rises and falls.                                                      |
| The Unhugged  | `unhuggedModel.ts`   | The boss. Nobody ever took it to the hug zone. Large, soft and lonely, with arms far too long. It bursts into hearts when it dies. Sad and lovable, and still a boss. | `embrace`: arms wide open, then shut around everyone. `erupt`: it sobs, and the ground bursts. |

## What holds for all

- The look is the game's: `docs/artDirection.md`, and `ratModel.ts` with `ratShapes.ts` as the example of a
  monster the user likes. Stylised and low-poly, never realistic. Funny and a little sad rather than gory.
- **Told apart at a glance from the game's camera**, 57° from above, by outline first and colour second. The
  harbour is dark and blue, with amber lamps and green growth, so mid-valued bodies with one saturated accent.
- **The attack can be read half a second ahead.** `pose.progress` goes from -1 to 0 in the wind-up, the blow
  lands at 0, and then it goes to 1. Colours alone aren't enough.
- They move: walking from how fast they get about, an idle of their own, and a jolt when `flash` rises.
- Bodies face +x and stand on y = 0. `height` and `radius` come from the actor. The outline may differ from
  the radius, but the feet stay about within it.
- Budget: 1,400 triangles, 4 meshes with one or two materials, 3,500 for the boss. Many may be on screen.
  Merge what moves together, and use vertex colours.
- Every material comes from `createMaterial`, and is in `materials`, or hits don't light it up.
- No game rules, health, speeds or skills change. Texts and names stay, too.
