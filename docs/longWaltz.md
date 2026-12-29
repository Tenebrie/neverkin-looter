# The Long Waltz

A first design of a new place for rifts: a sunken ocean liner. It follows the concept art
`longWaltz` of 2026-12-26, and `reefThatWas-boss` for the whale. What isn't said here is as in `drownedHarbour.md` and
`harbourMonsters.md`. **[new]** marks what the game can't do yet.

**A first look of it is built** (2026-12-29), to judge how it looks. Nothing in it is final. **To see it:** `rift 5 --in longWaltz`
or `gym longWaltz` in the game's terminal, or Long Waltz in the rift workshop. It doesn't come up by chance. Its four
monsters live there, with borrowed attacks, and its boss is the harbour's. "What is built" at the end says how it differs from this design.

## The idea

A liner crossed the same sea for years, with a band on board. A whale heard the waltz through the hull, took the ship for
another whale, and answered every night. When the ship went down, the whale stayed beside it.

**So this is the whale's memory of the ship,** and the Bloom keeps it. The whale never saw the inside. It only listened.

- **What made a sound is perfect:** the piano, the glasses, the footsteps, the waltz.
- **What only had a look is a guess:** doors on their side, a staircase into a wall, dancers who are one creature because
  they always moved together.

Every odd thing in the ship should pass one test: would someone get it wrong who had only heard it?

## The name

1. **The Long Waltz.** My favourite. It names the song, which is what the whale kept.
2. **All Ashore.** What the crew calls before leaving. Nobody went.
3. **Second Sitting.** Dinner on a liner came in two sittings. This is the third.
4. **The Listing.** The ship leans to one side. It also sounds like an advertisement for a flat.
5. **Below the Band.** Where the whale was.

The boss is **The Wallflower**. It has waited outside the wall of a ballroom, and nobody ever asked it to dance.

## The pictures, from above

**Downhill is always west,** to the left of the screen, in every room. We can't tilt the floor, so we show what the tilt did.
Furniture has slid to the west side, with long scratches in the parquet behind it. Still, dark water lies there too, painted
on the ground and harmless. After three rooms, players know which way the ship leans. The water is `flood`
in the ground of a tileset.

**Chandeliers are light, not objects.** One that hangs would cover the players. So we see its pool of light on the floor, with
the shadow of its arms, a little west of the middle. It keeps still. When the whale passes, all pools swing once, slowly.
**[new]** Fallen chandeliers may be pillars, as a wide ring of brass looks good from above.

**Windows are light on the floor.** Each porthole in a north wall lays a long teal oval into the room. The portholes
themselves are seen too, as north walls face the camera. When the whale swims by, its shadow crosses the ovals one after
another. The ovals are there, see `window` in `src/sim/models.ts`,
and the shadow isn't. **[new]**

**Lamps stay the only guide.** The pictures are full of golden light, which would look like the amber of the way. So
chandeliers are pale, like candle wax, and dim, and never near a door. Wall lamps are brass without a flame. The ovals are a
greenish teal and lie flat. Here too only way lamps are amber and only side lamps are blue, though a place may choose others.

**Enemies stand out by value first,** and by colour second.

| What                      | Colour                                                                 |
| ------------------------- | ---------------------------------------------------------------------- |
| Parquet, where one fights | worn grey-brown, mid-valued, lighter than in the pictures              |
| Carpet, along the edges   | dusty burgundy, a little darker. It frames a room and runs in passages |
| Walls                     | dark plum-brown wood, tarnished brass                                  |
| Enemies                   | pale or bright on top: coral, cream, silver. Slate blue, never black   |
| Warnings on the ground    | the white-green of sea glass. Red would drown in this floor            |
| The Bloom                 | green, in corners, more of it near the boss                            |

## The rooms

Drawn as `RoomPlan` in `src/sim/roomPlan.ts` describes. A character is a cell of 2 × 2 m. Sizes are without the outer walls.
North is up. **These are the plans as they were designed.** Where a room is built, its plan in `src/content/rooms` counts.

`#` wall · `.` floor · `+` door · `c` corner clutter · `1` to `9` groups of monsters, 1 the main one · `$` chest · `@` arrival ·
`*` boss · a capital letter is something large, named below its plan. Doors on one side start a multiple of 4 cells apart.

**Turning.** What the texts below say about it was written before the rule that downhill is west. That leaves only one way: mirrored from
north to south, which the game doesn't know yet. **[new]** Until then, rooms are `fixed`. The clutter in the west corners is
furniture, and in the east corners growth or nothing. So built rooms name what is in each corner, as `c` is anything.

**The boarding hall** is where players arrive: 12 × 12 m, without enemies. `R` is the purser's desk, with one key on its hook.

```text
####++##
#.RR...#
#......#
+......+
+..@...+
#......#
#c.....#
###++###
```

### 1. The promenade, 40 × 8 m, with an alcove

```text
######################
#c..................c#
+.....1..............+
+...............2....+
#c...................#
########.....3########
########...AA.########
########++############
```

`A`: deck chairs. One has a towel on it, to keep the place.

**A long line.** Someone is ahead, and someone comes from behind: group 3 sleeps in the alcove, and wakes when the fight is
beside it. It may be mirrored from west to east
only, so that the portholes light the whole north side.

### 2. The cabins, 34 × 16 m

```text
##########++#######
##.1.#####...######
##c..#####..c######
###.#######.#######
+........4........+
+.................+
#######.#######.###
######...#####...##
######.2.#####.3.##
###################
```

**Doorways.** A narrow passage, with cabins of 6 × 4 m behind doorways 2 m wide. One pulls the enemies out, or gets pulled in.
One cabin leads on to another part of the ship. Shoes stand before every cabin, and group 4 is some of them. One pair stands
on the wall, and stays there.

### 3. The dining saloon, 28 × 20 m

```text
###########++###
#c.....TT......#
#......TT......+
#FFF...TT.3....+
#FFF.1.TT......#
#FFFF..TT..TT..#
#FFFF..TT..TT..#
#FFF.......TT..#
#FFF.....2.TT4.#
#..........TT..#
#c.........TT.c#
###++###########
```

`T`: long tables. `F`: a heap of tables and chairs.

**An S.** Two long tables cut the room, so one sees those behind a table before one can reach them. The heap is everything that
wasn't bolted down. One table in it is still laid, and nothing on it has slipped. The room may be mirrored from north to
south only, as the heap has to lie in the west.

### 4. The grand staircase, 28 × 24 m: the landmark

```text
##########++####
#c.............#
#......1.......#
#..............+
#....SSSSSS....+
#....SSSSSS....#
+....SSSSSS....#
+....SSSSSS....#
#....SSSSSS....#
#....SSSSSS.2..#
#..............#
#.....3........#
#c............c#
##########++####
```

`S`: the staircase, which nobody can climb. A red velvet rope between brass posts closes its open side, along the edge of what is
solid, and behind it lies a slide of luggage and chairs that came down the steps.

**A ring.** One can run around the stairs, lead enemies in a circle, or split up and meet on the far side. They turn once and end
in a solid wall. From above it is a fan of burgundy steps in a brass rail, unlike anything else in the ship. It is in every
rift, once. The whale knew the sound of feet going up. It never heard where they went. It has doors on all four sides.

### 5. The baggage room, 26 × 20 m

```text
#####++########
#c............#
#......LLL....#
#..LL1.LLL4.LL#
+..LL.......LL#
+.............#
#.5.....LL.3..+
#..LLL.KLL....+
#..LLL2....LL.#
#.............#
#c............#
########++#####
```

`L`: stacks of luggage, higher than a person. `K`: a steamer trunk.

**Corners.** The stacks aren't in line, so nobody sees far, and nobody shoots far. Groups 4 and 5 are living steamer trunks,
where the rift has any. Asleep, they look like `K`, but their lock is polished. Players learn to look for that.

### 6. The galley, 20 × 16 m: a side room

```text
############
#c..GGGG...#
#...GGGG.$.#
#.1.GGGG...#
#...GGGG...#
#...GGGG.3.#
#..........#
#.....2....#
#.........c#
#++#########
```

`G`: the stoves.

**A U.** The chest is at its far end, so one fights around two corners to get there, and has them behind one's back afterwards.
This is where the waiters come from. One pot is still warm.

### 7. The music room, 16 × 12 m: the quiet one

```text
##########
#c.......#
#........#
#..PP.H..#
+..PP....+
+........+
#c.......#
####++####
```

`P`: a grand piano. `H`: one chair, which faces the largest window of the ship, in the north wall.

**No fight.** Pressing F at the piano plays one low note. A bar later, something outside answers it, and an eye as large as the
chair passes the window. **[new]** It is always the last room before the boss, and is never turned.

### 8. The ballroom, 32 × 18 m: the arena

```text
##################
#...............c#
+........*.......#
+.............BBB#
#.............BBB#
#.............BBB#
#FF...........BBB#
#FF..............+
#FF..............+
#FFFF............#
########++########
```

`B`: the bandstand, uphill. `F`: chairs that slid down.

**Open floor.** The north wall is all windows, and breaks between the corners. The whale's head comes in there, at `*`.
The room is wide rather than deep, so that one still sees the head from most of the south side. It is never turned or mirrored.

### How a rift strings them together

Ten rooms on the way, as today:

| Room | What                                                          | What one notices of the whale                      |
| ---- | ------------------------------------------------------------- | -------------------------------------------------- |
| 1    | The boarding hall                                             | nothing. The waltz, far away                       |
| 2    | The promenade                                                 | a shadow crosses the ovals, the length of the room |
| 3, 4 | Two of cabins, dining saloon and baggage room                 | a low note under the waltz                         |
| 5    | The grand staircase                                           | a knock on the hull. All pools of light swing      |
| 6–8  | Three of the same, or the promenade. Never one twice in a row | the note answers the waltz, closer each time       |
| 9    | The music room                                                | the eye                                            |
| 10   | The ballroom                                                  | the rest                                           |

Side rooms are galleys, and cabins with a chest in place of group 3. The staircase is a loop in itself, so the ship needs
none between rooms at first.

The waltz gets louder towards the boss. The surroundings can do that today, as their layers may grow with `depth`.

## The kit

Pieces keep the measures of the harbour's.

**First, in one go.** Enough for every room above to look like the ship:

1. **Panel wall,** 2 m: dark wood in frames, a brass rail at hip height.
2. **Porthole wall,** 2 m: a brass ring and teal glass.
3. **Cabin door wall,** 2 m: a burgundy door with a brass handle.
4. **Wrong door wall,** 4 m, rare: the same door, on its side.
5. **Ground:** parquet in the middle, carpet along walls and in passages. It is no model: see `planks` and `carpet` in
   `src/sim/tileset.ts`.
6. **Way lamp and side lamp:** one ship's lantern on a brass post, in two colours.
7. **Long table,** 4 × 4 m, set end to end.
8. **Heap of tables and chairs,** 4 × 4 m, and a smaller one for corners.
9. **Stack of luggage,** 4 × 4 m, and the steamer trunk, which the monster shares.
10. **Bloom growth** through a cracked porthole, for corners.

**Second,** what is seen once in a rift: the staircase, the piano and its chair, the bandstand with its instruments, and the
windows of the music room and the ballroom, the latter whole and broken.

**Can wait:** stoves (long tables stand in), deck chairs, the purser's desk, curtains, a fallen chandelier, a tea trolley, a life
ring with almost-letters.

## The mobs

| Who                   | Role                           | Falls in   | Unit    |
| --------------------- | ------------------------------ | ---------- | ------- |
| **Footsteps**         | a swarm, comes at you          | 0.6 s each | 8 to 12 |
| **The Couple**        | a fighter, comes at you        | 2 to 3 s   | 1       |
| **The Waiter**        | ranged, stays behind           | 1.5 to 2 s | 2       |
| **The Steamer Trunk** | a bruiser, slow and in the way | 5 s        | 1       |

**Footsteps** are the one I add, as nobody else comes in numbers. They are pairs of evening shoes with nobody in them. The whale
heard steps, and never knew that they belonged to people. They are a little too large, and bright: cream, silver, red. They
come from all sides and kick.

- **Special: Stamp.** All pairs near a player rise on tiptoe for 0.75 s, each with a small ring under it. Then they stamp at
  once. Step out between them.

**The Couple** never walks. It waltzes, two steps ahead and one aside, so it comes in curves. From above, it is a full circle of
bright red gown with a slate-blue half. Its blows are quick, without a warning.

- **Special: May I.** They bow to each other for 0.9 s, and a lane of 8 × 2.5 m shows on the floor. Then they whirl along it, and
  take whoever they touch to its other end. It hurts little, and parts friends. Step aside, and their backs are turned.

**The Waiter** stays behind the others. He is one creature, a crab who is a waiter: his broad shell is his head and his body, with
a white shirt, a bow tie and a tailcoat on its lower half. One claw holds the tray up high, which is the brightest thing about
him from above, and the other has the cloth over it. He walks on six thin legs in polished shoes, sideways or at least with a
shoulder ahead, his eyes on whoever he serves and his tray away from them, and faces them to throw. His role is to make players
leave the brawl for a moment and fetch him. How he attacks is open.

- **Special: Service.** He lifts his tray for 1.5 s, in full view, and then every friend within 6 m gets a barrier. Any push or
  stagger spills the tray, and he has to pick up the cups.

**The Steamer Trunk** passes for luggage until one comes close. It bites with its tusks and is hard to push.

- **Special: Packing.** Its lid opens wide for 1 s, with a cone of 5 m before it, which pulls gently. Then it snaps shut, for a
  fifth of one's health. If it catches nobody, the lid jams for 2 s, and it takes more damage. When it dies, it bursts into
  someone's holiday clothes.

**Together:** the Couple parts the group, the Footsteps fill the gap, the Trunk closes the lane, and the Waiter undoes the work.
Each has a plain answer: step aside, step out, get behind it, go and fetch him.

**By rift level:** the first three live here from the start, and the Trunk joins at level 4, as the Brute does in the harbour.

**The bandleader is better left out.** His outline is a fan of ten arms seen from the front, and from above it falls together. A
second giant who makes music would also take the scene from the whale. And the whale never knew that anyone led the band.
What stays of him is better: **the instruments play by themselves,** on empty chairs, on the bandstand of the arena.

## The Wallflower

### A large body, seen from above

It is about 26 m long, nearly as wide as the screen. So the fight never treats it as a body to walk around:

- **For the rules, the whale is one round target,** about 2 m in radius. First that is the head, later the heart. It never
  chases anyone, and is where the song puts it.
- **The rest is picture and shadow.** What hurts is always drawn on the floor, never judged by where a bone is.
- **Up in the water, it is only a shadow** that glides over the floor, with stripes of light between the ribs.
- **It is made of bones, so one sees through it.** Where a player stands behind one, it fades.

### The grammar of the song

A bar has three beats. At 120 beats a minute that is 90 ticks, or 1.5 s.

- **Everything lands on a one.** Its warning appears on the one before, or two bars before for the largest. So two and three
  are the time to move. Whoever has a sense of rhythm can stop looking.
- **Four bars are a phrase,** 6 s. The whale picks one attack for each phrase. The last bar is calm.
- **Phases change between phrases.** The music can then loop by phrases, however long a phase takes.
- **Nothing changes the beat.** Slows, stuns and haste on the whale don't move an attack. If it breaks, it sinks to the floor on
  the next one, and only the piano plays for two bars.

### How it begins

The instruments play, and nothing else happens. Once someone steps onto the open floor, the shadow passes the windows, the
lights go out, and the band stops. After a bar of silence the windows break and the head comes in. The sea stays
outside, smooth as glass. Only the picture breaks: the edge of the floor stays where it was.

### The phases

Alone, it should take 60 to 80 s. That is above the 40 to 60 s of `balance.md`, as there are bars to rest in.

**One: at the window,** down to 65% health. The head lies on the north edge of the floor, within everyone's reach.

| Attack      | The warning, for a bar                             | What lands                                                             | What to do                        |
| ----------- | -------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------- |
| **Call**    | calm lanes, 3 m wide, lead from the jaws outwards  | a ring of sound crosses the room in two bars, except in the lanes. 20% | stand in a lane, or dodge through |
| **Flipper** | the shadow of a fin over the west or east end, 8 m | the fin sweeps it, and pushes towards the middle. 25%                  | leave that end                    |

**Two: the box step,** down to 30%. The whale swims over the room, and lays its ribs down around the floor like the posts of a
hall. **Everyone now fights inside the whale,** around its green heart, which hangs low in the middle.

The heart divides the floor into four quarters. On every one, three of them ring, for 20%, and one is calm. The calm one moves
on by a quarter each bar, and changes direction after each phrase. The next one glows a bar ahead. So everyone walks around the
heart, a quarter to a bar, and keeps hitting it. **That is a waltz, and nobody had to be told.**

With every second phrase, a few **Footsteps** come in at the doors. They dance along the walls, and join in when the phrase ends.

**Three: the dance,** to the end. The band plays at full strength. The whale takes turns:

| Attack   | The warning                                                  | What lands                                         | What to do                    |
| -------- | ------------------------------------------------------------ | -------------------------------------------------- | ----------------------------- |
| **Leap** | a shadow grows for two bars, 12 × 8 m, under one player      | the whale comes down. 35%, the most it ever does   | lead it to the side, then run |
| **Rest** | after a leap it lies there for two bars, with its heart open | nothing, and the heart takes a third more damage   | everything one has            |
| **Call** | as before, but from where it lies, and to all sides          | as before. With each ring, the lanes turn a little | walk with the lane            |

**The end.** It doesn't fall apart. The band plays the last four bars, the coral on its bones lights up, and it swims out with
the music. The heart stays, and opens with the loot. The victory line: _The Wallflower has finally been asked to dance._

### Alone and with four

- **Alone,** no attack needs a second person, and outside of leaps a sword always reaches the target.
- **Lanes:** three for one or two players, five for more. Two can share one.
- **The flipper** takes the end with more players. **The leap** picks whoever was picked least.
- **Quarters** are the same for all. With four, one sees four people waltz.
- **Footsteps** come as three pairs, and two more for each further player. The whale's health grows with `crowded`, as today.
- **Percentages** are of a player's health. One mistake costs, and three or four in a row kill, unless someone heals.
- **Modifiers:** of those that bosses roll today, Frenzied and Stormbound have a beat of their own. This boss shouldn't get them.

## The gown

**Plus One.** Unique, chest. Dropped by the Wallflower.

> There is still a hand on the small of your back. It leads well.

**Look.** The dancer's gown, brighter than in the picture: garnet silk, bare shoulders, and pale coral along one side, where it
was grown to the tailcoat. A white glove rests on the back, and holds on.

**Who wears it.** Both bodies have a chest slot, and every gender gets the same gown, fitted to them. The skirt starts at the waist.
On two legs it falls to the ankles, slit at one side, over whatever is on the legs. On a cervitaur it opens at the front, and
lies over withers and flanks as a train, above what is on the back. A Dancer keeps her ribbons, so there it is a short
overskirt. A honse has no chest slot, and drops it like any other coat.

It gives barrier, as the Gala Gown does. Its effect is the user's own (2026-12-26):

> Your skills are empowered when cast on [[rhythm]]. Changes your [[rhythm]] to 3/4.

- **[[Rhythm]]:** "You hear the metronome counting the time." The gown shows it too: a small glow on the first two counts,
  and bright red on the third.
- A skill counts within a short window before and after the strong count.
- With a boss that has a song, the count is the boss's, such as 4/4. The tempo is that of whatever music plays.
- It empowers damage at least. **Empowered** may become a keyword, and rhythm a mechanic of its own if it works well.

Proposed by the lead developer, not agreed on yet:

- Empowered: 50% more damage, healing and buildup.
- The strong count of the metronome is the first beat of the music's bar, where people hear it.
- The client says when the skill was cast, as it does for hits, so that lag doesn't matter.
- It ticks only in fights, and only its wearer hears it. All wearers share the same count.
- Attack speed that fits the count lands on it every time, on purpose.
- The game already has a buff called Rhythm, in `aerialSlam.ts`, which needs another name.

## What the game can't do yet

In the order in which it is needed. Several places, drawn rooms, and a ground of parquet, carpet and water that knows where
downhill is were the first three on this list, and exist by now.

1. **Rooms mirrored from north to south,** so that they vary and still lean to the west.
2. **The shadow of a chandelier's arms** on the floor, and pools of light that swing.
3. **A target that moves** from head to heart. Phases are there: the Fountain Diva has them, see `divaParts.ts`.
4. **A song in bars of three.** There is one beat for everyone, see `src/sim/beat.ts`, and a song that follows a boss, see
   `src/client/sound/songs`. Its bars have four beats.
5. **A ring of sound with lanes left out of it.** Slices, quarters among them, and lanes are there, see `src/sim/area.ts`.
6. **Moments outside a fight:** the shadow, the swinging lights, the piano's answer. Everyone has to see them at once.
7. **For the gown:** a unique that belongs to one boss, as all share one pool today, and for its first effect something that
   draws enemies.

## Questions for the user

1. **Is this Moiré's ballroom?** The same ship on another night, decided (2026-12-26). Hers is also a flooded ballroom, on the night of its last gala (`moire.md`). I would make it the
   same ship on another night, so that The Last Dance can happen here later. Or should they stay apart?
2. **What is the song like?** One tempo of 120 is enough for everything above. Slow at 90, and double at 180 for the last phase,
   fit the ticks too. And is this the fight to your music that TASK-105 means, which you wanted to meet blind, or another one?
3. **May the whale leave instead of dying?** Yes, after dropping its loot (2026-12-26). The user is open to a fight that is more
   of a guardian's challenge than a big enemy.
4. **How does one get here:** by chance. The first rifts show every place once, and no place comes twice in a row (2026-12-26).
5. **Which effect should the gown have?** The user's own, see above.

## What is built

The kit is `scripts/liner*.py`, built with `npm run models:liner`, and the place is `src/content/places/longWaltz.ts`. All of "First, in
one go" is there, and of the second the staircase, the piano with its chair, and the window of the music room, whole. Besides, there are a wide
window with a shoal behind it, a sofa, a pair of shoes, a fallen chandelier and a column.

| Room                 | How it differs from its plan                                                   |
| -------------------- | ------------------------------------------------------------------------------ |
| `boardingHall`       | 24 × 14 m. Luggage and a sofa, and no purser's desk yet                        |
| `shipPromenade`      | Sofas and a trunk under the windows, no deck chairs yet, and a wider alcove    |
| `diningSaloon`       | A door on the left as well, as the way comes from there                        |
| `grandStaircase`     | Two columns                                                                    |
| `baggageRoom`        | Stacks of 4 × 4 m only                                                         |
| `shipGalley`         | Long tables stand in for the stoves                                            |
| `musicRoom`          | 20 × 14 m. Nothing happens at the piano yet                                    |
| `cabinSuite`         | Not in this design: one large cabin as a side room, until there are the others |
| `shipPlaceholderEnd` | A placeholder: an empty hall for a borrowed boss                               |

- **The staircase fills a square** rather than a circle, as what is solid is made of cells.
- **A chandelier that hangs** is a pool of pale light with a few crystals below it. One that fell is solid, and still burns.
- **Side lamps have a shape of their own,** low and round, for whoever doesn't see their colour, as in Wetfield.
- **Its monsters have bodies and ways of moving of their own,** and borrow their attacks: `spit`, `bagSwing`, `bite` and `bagBump`. A sleeping Trunk stands among luggage, and Footsteps
  beside the shoes that somebody left.
- **There are seven rooms on the way,** not ten: the boarding hall, two others, the staircase, one more, the music room and the end.
