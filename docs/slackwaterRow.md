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

The kit's metres, x to the east and y to the south, as in `town.ts`. The camera looks from the south,
from above. Players start at (0, 0). Turns are counterclockwise as seen from above.

**Everything is 1.3 times larger in the world,** see `TOWN_SCALE` in `townScale.ts`, because Briar is wide and the
town felt tiny around her. Pieces are still built, and placed, in the kit's own metres. Lamp posts are
larger again, so that nobody walks into the lantern with their antlers.
The decks, as rectangles by their middle:

| Deck       | Middle     | Size    | Turn  | Material                    | What stands on it                                        |
| ---------- | ---------- | ------- | ----- | --------------------------- | -------------------------------------------------------- |
| The square | 0, -3      | 12 × 18 | 0°    | steel pontoon               | the conduit at (0, -8), the rift gate, the storage       |
| The ferry  | -13.1, -4  | 13 × 12 | -1°   | a ferry's worn painted deck | Innsmouth along the north, its terrace                   |
| The yard   | 12.6, -4   | 12 × 12 | 1°    | tarred planks               | the workshop along the north, the dummy, the curio stall |
| The market | 12.9, 6.7  | 12 × 8  | -1.5° | pale planks                 | stalls around an open middle                             |
| Home       | -12.6, 7.2 | 12 × 9  | 1.5°  | mixed planks and plates     | three cabins around a fire                               |

**The Extra part** is south of the market, over a gangway: a raft of 8.6 × 4 m at (12.1, 14.4), see `extra` in
`town.ts` and `slackwaterExtra.py`. Nobody needs anything there. It is the lead developer's own corner, and
the user has the veto.

The tailor's narrowboat lies south of the square. The decks are joined along their whole sides, and the
seams are plated over, so the town is one floor.

**Ways.** Players go from anywhere to anywhere: shops, storage, crafting, the rift. `npm run town:paths`
walks every such pair and adds up how far it is and how many things stand on the straight line, with the
places visited most counting most. Keep that low when moving or adding something, but not at the cost of
the town's flavour. It also names places that one fits into only just, and gets stuck in: close such a gap
or open it. Decoration belongs along edges, never in front of a counter or where decks meet.

**Tall things stand along the north edge of their deck,** with their fronts to the south, so they never
hide a player. What stands along the south edge is lower than a metre. The food stall is the exception: it faces north,
and the cook stands beside the awning to be seen.

## Who works here, and where

The user's (2026-12-22): the town needs a place to shop, a place to craft, and a way to get at one's
storage. One can talk to all of them. The clerk opens one's locker, and the parts dealer, the gardener,
the curio dealer and the bartender trade. The gambler takes bets. The bartender also plays cards. What the others do is still to
come: TASK-52.

| What         | Where                                  | Who stands there                                    |
| ------------ | -------------------------------------- | --------------------------------------------------- |
| **Storage**  | the left-luggage office, on the square | a clerk behind the counter                          |
| **Shops**    | the market, and the curio stall        | the parts dealer, the gardener and the curio dealer |
| **Crafting** | the workshop, in the yard              | the mechanic, at the workbench                      |
| Outfits      | the tailor's barge                     | the tailor, on the free deck at its east end        |
| Rumours      | Innsmouth                              | the bartender, and guests on the terrace            |
| Gambling     | a table on Innsmouth's terrace         | the gambler                                         |
| Rifts        | the conduit, and the gate beside it    | one of the team, at the control desk                |

**The left-luggage office** has a counter with a wall of mismatched lockers from a drowned railway
station, around (-4, -5.9), west of the way from the start to the conduit. Everyone passes it before
and after a rift, so it is the closest of all.

**A place for a person** is a free circle, 0.5 m in radius, from which they are seen from the game's
camera from the waist up, with no roof or awning over them in the picture. In front of it, players need
a free strip at least 1.5 m deep to stand and trade. Each such piece marks the spot with `person` on the
deck, so the game can find it.

**The people** are entities, in `src/content/entities/townspeople.ts`, and stand where `town.ts` puts them. How
each looks, what they hold and what their hands do all day is one file in
`src/client/render/three/townspeople`, on the same body and in the same garments as players. They look up at
whoever is close on every player's own screen, so the server knows nothing about it.

## Rules for a piece

- One function per piece in the `slackwater*.py` of its artist. Rebuild with
  `npm run models:slackwater -- <names>`, or everything without names.
- The front faces south (+z). The origin is in the middle of its footprint, on the deck at y = 0. What
  floats beside a deck reaches down to the sea at -0.6.
- **Triangles:** up to 15000 for Innsmouth, 10000 for the conduit, 9000 for each home, the workshop and the luggage office, 8500 for the stalls and the
  tailor's barge, 8000 for the rift gate and for each part of the city around, 5000 for other boats, 450 to 1900 for a prop. Use what it takes to see at once that something
  is old, crooked, repaired and lived in. Spend it on the outline and on what the camera sees, which is roofs before fronts.
- **What it is made of:** `piece.add(..., surface="wood")` covers a part in worn wood, `"metal"` in aged metal and `"canvas"`
  in sailcloth. The part keeps its colour. The grain runs along its longest side, so give it to a shape before that is turned. `smooth=True` rounds off
  gentle folds, for cloth. `piece.weathering` says for each place how strongly the surface shows and how damp it is, such as next to
  the water, and `info={"lies": True}` keeps flat things from darkening what they lie on. A piece needs at least one part without a
  surface. The market, the tailor's barge, all
  buildings and the city around use this. `wornShapes.py` has what stalls share: crooked poles, uneven boards and awnings that sag.
- **Floors are flat and calm,** so that people, loot and effects stand out. A board is one strip without sides, from `lay_boards` in
  `deckShapes.py`, over ground in a deeper shade of their own colour that shows in the gaps, see `shade_of`, as black lines are too harsh. The game rounds off its edges in light, see `roundedEdges.ts`. Boards are cut only
  where their colour would show a step. A steel plate is one quiet colour that shifts over its whole length, with rust only in its seams, as
  blotches all over a floor look like camouflage and hide what lies on it. Real shapes go where a deck has a story and nobody fights over small things: a rim that broke, a
  board that came up, ropes where decks are joined.
- **Buildings** share `wornBuildings.py`, and what people carry up to their roofs is in `wornRoofs.py`. `settle` lets a finished building lean
  with all that is on it, except for the conduit and the rift gate, whose light and rift have to match them. Roofs are made of things that lie over each other at different heights, with corners that have
  come up, and nothing on them ends where the next thing does. Floors that people walk on stay flat and calm. `drop_unseen(piece, turns)`, called last, leaves out what no camera
  sees, for every way in which `town.ts` turns the piece. It keeps the backs and undersides that draw shadows, as the game's
  shadows are those of the faces turned away from the moon.
- **Model what changes the outline or casts a shadow,** and leave the rest to the surface. Large, soft changes belong in the
  colours that `piece.paint` gives, such as paths, damp and grime.
- **People are 1.7 m tall,** and Briar about 2.2 m with her antlers, in the world's metres. Doors are
  2.2 m in the kit's.
- **Judge from the game's camera, in the game's light.** `npm run models:sheet` first, then a photo in
  the game with a player beside it.
- **Wear tells who lives there.** The container's gardener paints as far up as an arm reaches, whoever collects doors has gone on
  with the roof, and the deckhouse is kept as a ship. The first lines of each script say it.
- **Metal is one quiet colour** that shifts softly over its whole length, as blotches look like camouflage. `get_strength` in `wornBuildings.py`
  keeps its surface faint on every building. Rust is painted, and only where there is a reason for it: at a lower edge, in a seam or where water
  runs, see `add_runs`.
- Original designs of this world. No real brands, and no pieces copied from another game.
