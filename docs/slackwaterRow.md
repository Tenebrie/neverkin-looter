# Building Slackwater Row

The plan for the hub as a town of barges, for everyone who builds a part of it. What the town is and
why is in `barges.md`, and how things look in `artDirection.md`.

## What the first corner taught us

The user accepted the corner as the direction. Compared with it, the town should be:

- **Easier to read.** Much of the corner sinks into brown murk under one orange light, and buckets and
  crates become black blobs. Use mid-valued base colours, clearly apart from the deck they stand on, and
  let the light darken them.
- **Less of a grid.** Decks are turned by a few degrees, differ in size and material, and overlap.
- **Richer in accents.** Every place has one colour of its own that is seen from across the town.

| Place          | Its colour                                | Its light                         |
| -------------- | ----------------------------------------- | --------------------------------- |
| The conduit    | green, and salvaged yellow steel          | cold green, the strongest in town |
| Innsmouth      | wine red and brass                        | warm windows, string lights       |
| The workshop   | faded orange tarp                         | white-blue sparks, a work lamp    |
| Tailor's barge | plum and teal cloth                       | a paper lantern                   |
| Curio stall    | midnight blue, with small shiny things    | many tiny odd lights              |
| The market     | striped awnings, cream with one more each | bare bulbs                        |
| Home           | painted cabins: ochre, pale blue, rose    | curtained windows, a fire barrel  |

## The map

Metres, x to the east and y to the south, as in `town.ts`. The camera looks from the south, from above.
Players start at (0, 0). Turns are
counterclockwise as seen from above. The decks, as rectangles by their middle:

| Deck       | Middle    | Size    | Turn | Material                    | What stands on it                       |
| ---------- | --------- | ------- | ---- | --------------------------- | --------------------------------------- |
| The square | 0, -3     | 12 × 18 | 0°   | steel pontoon               | the conduit at (0, -8)                  |
| The ferry  | -14.5, -4 | 13 × 12 | -2°  | a ferry's worn painted deck | Innsmouth along the north, its terrace  |
| The yard   | 13.8, -4  | 12 × 12 | 2°   | tarred planks               | the workshop along the north, the dummy |
| The market | 14.5, 7.5 | 12 × 8  | -4°  | pale planks                 | stalls along the north, the curio stall |
| Home       | -14, 8    | 12 × 9  | 4°   | mixed planks and plates     | cabins along the north, washing lines   |

The tailor's narrowboat is moored south of the square at (0, 8.5). Gangplanks join the decks.

**Tall things stand along the north edge of their deck,** with their fronts to the south, so they never
hide a player. What stands along the south edge is lower than a metre.

## Who works here, and where

The user's (2026-12-22): the town needs a place to shop, a place to craft, and a way to get at one's
storage. The people come later, and their places are built now.

| What         | Where                                  | Who will stand there                             |
| ------------ | -------------------------------------- | ------------------------------------------------ |
| **Storage**  | the left-luggage office, on the square | a clerk behind the counter                       |
| **Shops**    | the market                             | a keeper behind each stall, and the curio dealer |
| **Crafting** | the workshop, in the yard              | the mechanic, at the workbench                   |
| Outfits      | the tailor's barge                     | the tailor, on the free deck at its east end     |
| Rumours      | Innsmouth                              | the bartender, and guests on the terrace         |
| Rifts        | the conduit                            | one of the team, at the control desk             |

**The left-luggage office** has a counter with a wall of mismatched lockers from a drowned railway
station, around (-4.4, -4.5), west of the way from the start to the conduit. Everyone passes it before
and after a rift, so it is the closest of all.

**A place for a person** is a free circle, 0.5 m in radius, from which they are seen from the game's
camera from the waist up, with no roof or awning over them in the picture. In front of it, players need
a free strip at least 1.5 m deep to stand and trade. Each such piece marks the spot with `person` on the
deck, so the game can find it.

## Rules for a piece

- One function per piece in the `slackwater*.py` of its artist. Rebuild with
  `npm run models:slackwater -- <names>`, or everything without names.
- The front faces south (+z). The origin is in the middle of its footprint, on the deck at y = 0. What
  floats beside a deck reaches down to the sea at -0.6.
- **Triangles:** up to 9000 for Innsmouth and the conduit, 5000 for other buildings and boats, 600 for a
  prop. Spend them on the outline and on what the camera sees.
- **People are 1.7 m tall,** and Briar about 2.2 m with her antlers. Doors are 2.2 m.
- **Judge from the game's camera, in the game's light.** `npm run models:sheet` first, then a photo in
  the game with a player beside it.
- Original designs of this world. No real brands, and no pieces copied from another game.
