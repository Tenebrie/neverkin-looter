# Building the drowned harbour

The first memory of the Bloom, and the first look of a rift. For everyone who builds a part of it. What
the Bloom and its memories are is in `setting.md` and `barges.md`, and how things look in
`artDirection.md`. The rules for a piece of a kit are those of `slackwaterRow.md`, unless this says
otherwise.

## The place

A working harbour at night, decades under water, as the Bloom remembers it: it stands dry again, and the
sea never quite left. Wet quays, stacked containers, brick warehouses, sheet piling hung with weed. It is
the town's opposite: the same kind of things, but nobody is home. Eerie and beautiful, never gory, and
with the game's humour in the details.

**Slightly wrong.** The Bloom copies what it doesn't understand. One wrong thing in about every third
piece: a door halfway up a wall, a bollard moored to itself, a clock with thirteen hours, a stair into
nothing, crates labelled with almost-letters, small fish swimming slowly through the air, a boat moored
upside down. Quiet jokes, that one finds.

**The Bloom holds it together,** and shows at the seams: green growth where walls meet the ground, and
more of it the further from the entrance.

## Colours and light

| What                           | Colour                                                             |
| ------------------------------ | ------------------------------------------------------------------ |
| Ground: wet concrete, cobbles  | cool grey-blue, mid-valued, so that monsters and effects stand out |
| Brick, piling, timber          | muted plum-brown, slate blue, grey-green                           |
| Containers, hulls, signs       | faded coral, mustard, teal: the accents, a few in view, never many |
| The Bloom                      | green, glowing faintly                                             |
| Lamps on the way to the boss   | amber, as the torches of today                                     |
| Lamps on the way to side rooms | blue, as the torches of today                                      |

Players read the way from these two lamp colours, so nothing else shines amber or blue.

**A fight is always readable.** The ground stays calm: low contrast, no clutter in the middle of a room.
Detail belongs on walls, in corners and along edges.

## What is settled

- **The rules of the game don't change.** Rooms, passages, pillars and what is solid stay as
  `src/sim/dungeon.ts` carves them, in cells of 2 m. This is only how they look.
- **World metres, 1:1.** The town's scale of 1.3 doesn't apply here.
- **Walls are pieces of the kit,** 2.3 m high and 2 m wide, or 4 m for two cells in a row, chosen by each
  client from the position, never sent. The front is at z = 0 and faces +z. It may stand out by up to
  0.16 m, and reaches back by 0.5 m. Both ends join any other piece at a flat edge. Up to 250 triangles
  per 2 m.
- **Tops of walls** fade into darkness further back, as they do now, so the memory seems to end there.
- **Pillars** fit a circle of 0.85 m: a crane's leg, a stack of drums, a mooring post as thick as a tree.
- **The kit** is `scripts/harbour*.py`, built with `npm run models:harbour`, made of the shapes in
  `slackwaterKit.py`. Pieces of Slackwater Row may be used again where they fit.

## The first sample

One room, its passages and a few monsters, photographed with the game's camera and light, for the user to
judge before the rest is built.
