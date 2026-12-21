# The Barges and the rift: a proposal

A proposal for the hub and the rift, from the lore in `docs/setting.md`. Not decided: the user
reads it and chooses. Today the hub is a forest clearing with tents, and the rift is caves of rooms
and passages.

## The hub: a mooring of the Barges

A cluster of old vessels tied together at the edge of the Barges, where a small team has anchored the
conduit into the Bloom. Small, crowded and warm, with the strangest thing in the world in the middle
of it. The game's own tone: the world is in a bad way, and people here live anyway.

**Ground.** Decks of different heights and materials, joined by gangplanks and lashed with rope:
rusty steel, tarred planks, a ferry's painted deck. The edges are the sea, which replaces the trees
as the border of the map: green, thick and slow, rippling like jelly, glowing faintly at night. The
Dykewall stands in the distance on one side, with lights along its top.

**What is there**, with the entities of today where they fit:

| Place                  | On what                                             | What it does                                                                                                                                                         |
| ---------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The conduit**        | a steel pontoon in the middle, cables to every deck | The riftstone, rebuilt as the team's rig: a frame of scaffolding and salvaged electronics around a column of green light that reaches into the water                 |
| **The Tilt**           | the hold of an old ferry, listing a little          | The bar. Dredgers after their shift, a bartender who stopped correcting for the slope, bottles held in place with wire. Later a place for people, rumours and quests |
| **The workshop**       | a trawler's deck under a tarp                       | Where gear is made and mended: the crafting station, when crafting comes                                                                                             |
| **The tailor's barge** | a narrowboat with clothes hung along its roof       | The outfit wardrobe                                                                                                                                                  |
| **The curio stall**    | a converted lifeboat full of shelves                | The curio cabinet: a dealer in odd things that came out of the rifts                                                                                                 |
| **The market**         | a row of stalls on a flat barge                     | Food, parts, rumours; the stall of today, and more                                                                                                                   |
| **Home**               | cabins and containers around the edge               | Where the heroes and the team sleep; washing lines strung between masts over everything                                                                              |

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
- **The sea** is the renderer's work: a slow, thick surface with a green glow.

## Questions for the user

1. Is the hub one mooring of the Barges, or should it grow along with the game?
2. Names: **The Tilt** for the bar, and what is the mooring called?
3. Which memory first: the drowned harbour is closest to Veridian and the hub, and shares pieces
   with it.
