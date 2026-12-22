# The Barges and the rift

The hub and the rift, from the lore in `docs/setting.md`. The user accepted the direction and left
the details to the lead developer (2026-12-21). The hub is built, as mapped in
`slackwaterRow.md`. The rift is rooms and passages in the look of the first memory,
see `drownedHarbour.md`.

## The hub: Slackwater Row

A town, as in other games of the kind, with many people in it: a few old vessels lashed together
and decked over into one platform at the edge of the Barges, named like a street, as moorings there
are. Slack water is the still moment between tides, when barges can be moved and tied up. A small
team has anchored the conduit into the Bloom here. Small, crowded and warm, with the strangest thing
in the world in the middle of it. The game's own tone: the world is in a bad way, and people here live anyway.

**Ground.** Decks of different materials, joined for good with plates and planks:
rusty steel, tarred planks, a ferry's painted deck.

**One large floating city, not islands** (the user's, 2026-12-22). The Barges have been joined for years,
permanently, into large groups like city blocks. Slackwater Row is one block. Its seams are plated over,
and the next blocks lie across narrow canals, which are the border of the map: green, thick and slow,
rippling like jelly, glowing faintly at night. Small rowing boats would struggle against the Bloom, so
there are none. The Dykewall stands in the distance on one side, with lights along its top.

**What is there**, with the entities of today where they fit:

| Place                  | On what                                             | What it does                                                                                                                                                                                                   |
| ---------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The conduit**        | a steel pontoon in the middle, cables to every deck | The riftstone, rebuilt as the team's rig: a frame of scaffolding and salvaged electronics around a column of green light that reaches into the water                                                           |
| **Innsmouth**          | the hold of an old ferry, listing a little          | The bar. Dredgers after their shift, a bartender who stopped correcting for the slope, rumours of dockworkers who went too deep, bottles held in place with wire. Later a place for people, rumours and quests |
| **The workshop**       | a trawler's deck under a tarp                       | Where gear is made and mended: the crafting station, when crafting comes                                                                                                                                       |
| **The tailor's barge** | a narrowboat with clothes hung along its roof       | The outfit wardrobe                                                                                                                                                                                            |
| **The curio stall**    | a converted lifeboat full of shelves                | The curio cabinet: a dealer in odd things that came out of the rifts                                                                                                                                           |
| **The market**         | a row of stalls on a flat barge                     | Food, parts, rumours; the stall of today, and more                                                                                                                                                             |
| **Home**               | cabins and containers around the edge               | Where the heroes and the team sleep; washing lines strung between masts over everything                                                                                                                        |

The Hug Statue stays, somewhere it can be found.

**Light.** Warm lamps, string lights and bonfires in barrels against the cold green glow of the
sea and the conduit. Rain now and then.

## The rift: the Bloom's memories

The conduit makes the Bloom manifest a place and hold it long enough to take things out of it. It
can only manifest what it has taken in, so each rift is a **memory**: its own tileset, palette and
props, with the same rules of rooms and passages underneath.

- **Drowned harbour:** quays, cranes, sunken boats, fishing nets, harbour offices.
- **The mall:** a shopping centre from the 2050s, escalators, shop fronts, a food court, fountains.
- **The reef:** a coral reef that is gone, bright and alive, with fish swimming through the air.
- **The ship:** the decks and corridors of a ship it swallowed, cabins, engine rooms.
- Later: towns, forests, and memories of people.

**Slightly wrong.** Like the orks it is likened to, the Bloom gets things a little wrong, and that is
part of the fun: signs with misspelled words, doors on ceilings, fish in the air, a staircase that
goes nowhere, a sea that is green where it shouldn't be. Green growth creeps over everything at the
edges of a memory, where the Bloom's hold is weakest.

**Who fights back.** The **infested**, Bloom-controlled bodies: dockworkers, divers, sailors, some
smarter than others. And **manifestations**, things the Bloom makes from its memory, which look
almost like what they copy. The monsters of today fit: grunts and brutes as infested, spitters and
menders as growths of the Bloom, rimelings as manifestations of cold deep water.

**What comes out.** What a memory holds is real enough to take: cloth, metal, copper, parts. These
are the crafting materials of `docs/itemDesign.md`, and each memory gives its own.

## Building it

- **Simple pieces built in code**, as now: planks, railings, crates, barrels, ropes, bollards,
  lamps, washing lines. Their textures (hull paint, canvas, signs, posters) from local image
  generation.
- **Meshy only for large pieces that are reused:** a ferry hull section, a trawler, the conduit rig,
  a crane. Its models get flat shading and simple colours in our renderer, so they match the rest.
  Every model goes through `npm run models:sheet -- --inspect` before it is used. The trial's
  mistakes: models centred on their origin although the bottom was asked for, back walls and floors
  inside out, open seams, a loose plank, and undersides painted magenta where Meshy saw nothing.
  `npm run models:fix` repairs them in Blender and gives them one colour per face, as our props
  have: this works for shapes and plain colours, but patterns across Meshy's large faces (awning
  stripes, signs) are lost. Pieces with patterns would need a small texture reduced to a few colours,
  and the prop material would need textures. Image-to-3D from a picture in our own style is the next
  thing to try.
- **The sea** is the renderer's work: a slow, thick surface with a green glow.

## Decided

- The hub is one town, Slackwater Row, which grows with the game. The bar is Innsmouth (the
  user's name).
- The first memory is the **drowned harbour**: the shore is the classic first act of games of the
  kind, and it shares pieces with the hub.
