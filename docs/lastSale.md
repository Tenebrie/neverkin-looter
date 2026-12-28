# The last sale

The design of the drowned shopping mall. Its place is built, with the rooms of section 3, the kit of section 4 and black water,
and the mobs of section 5 live there. Its boss and all that belongs to the boss are not. The look, three of the mobs and the boss
come from the pictures in `logs/concepts/2026-12-26`, `lastSale-*`, which the user has accepted as they are. Everything else was a proposal.

**To see it:** `rift --in wetfield` in the game's terminal, or Wetfield in the rift workshop. It isn't among the places that come
up by chance until it has a boss, which `src/content/places/wetfield.ts` leaves out.

**[new]** marks what needed new code when this was written. Section 7 says what of it is there.

## 1. The place

A shopping centre of the 2050s, on the evening of its closing sale, with the sea coming in. The people left in
time. The mannequins stayed, so the Bloom learnt from them what people are.

**What the Bloom got wrong:**

- **It thinks the mannequins were the customers.** So they shop. It knows that customers carry bags, but not why, or when to
  stop.
- **It thinks that whatever went around with people was alive.** So trolleys walk, and a vending machine looks at you.
- **It never found the singer.** The fountain show had a voice, every hour, and nobody it belonged to. The Bloom felt sorry
  for the voice and built it a body from what it had: arms, mostly.

**Two rules that players can learn without a word:**

- **Every mannequin that is scenery faces the boss.** They heard the show begin and turned to look. Whoever is lost can follow their eyes.
- **Mannequins fall over and shatter** when someone walks into them or strikes there (the user, 2026-12-27), and their pieces
  can be kicked around. Only for the eye: the rules don't know of it, see `PropDef.topples`. So a room can be full of them,
  as the showroom is.
- **Whoever carries bags is alive.** A mannequin with empty hands is always scenery. So an ambush is fair, and still works.

From the atrium on, her song can be heard far away, and closer with every room.

## 2. Names

| Name                 | Plays on        | Why                                                               |
| -------------------- | --------------- | ----------------------------------------------------------------- |
| **Bloomwater**       | Bluewater       | My favourite. It could be a real mall, and it says what happened. |
| **Lakeinside**       | Lakeside        | The lake is indoors now.                                          |
| **King of Pressure** | King of Prussia | The grandest. It also sounds like a boss.                         |
| **Trawlford Centre** | Trafford Centre | Fits a world of dredgers and barges.                              |
| **Mall of Amerisea** | Mall of America | The most obvious one, for better or worse.                        |

The user chose **Wetfield** (2026-12-26), a play on Westfield. The sign at the entrance reads WE_TFIELD, as one letter
fell off.

## 3. The rooms

One character is a cell of 2 × 2 m, so rooms look taller here than they are. The camera looks from the bottom of the plan. Sizes are
those of the inside. **These are the plans as they were designed.** Those in `src/content/rooms` count, and differ in this:

- **Doors** start a multiple of 4 cells apart on each side, as `roomPlan.ts` asks for. So the promenade has its doors on the right where the
  planters were to stand.
- **Water is `~`,** as `W` is a letter for pieces like any other. Something that stands in water says `ground: 'water'`.
- **Mannequins stand in the plans,** as pieces that fill only a spot: one can walk around them within their cell.
- **The food court is 36 × 26 m,** with twelve islands of long tables in three rows, and lanes between them. The four round ones looked
  like a café.
- **More mannequins stand near the groups,** for Browsers to hide among, and there may be several chests in one boutique, as Wetfield has
  fewer side rooms than the harbour and as many chests.
- **The trolley bay has two pillars** in its middle lane and the food court four at its edges. Without the light of their tubes, both were
  too dark away from the walls.
- **The landing has its three groups from the start.** They become waves later, and its stairs stay dark until then.
- **The fountain court has water in the place of the fountain,** and the way home in front of it.

- `#` wall, `.` floor, `o` pillar, `c` clutter, `+` door. Doors that aren't used become wall.
- `1` to `9` where groups of monsters stand, 1 for the main one. `$` chest, `@` arrival, `*` boss.
- A capital letter is something large that nobody can walk through, named below each plan.
- `W` is black water in every plan, and `E` an escalator that leads into it.

**Black water is what makes this place different [new].** Nobody can walk or leap over it, but everyone can see and shoot
over it. So a room can keep fighters apart without hiding them. A glass railing runs along its edge. Escalators are scenery,
as rooms are flat.

### Entrance, 20 × 16 m

```text
####SSSS####
#c........c#
#..........#
+..........+
+....@.....+
#..........#
#..o....o..#
#..........#
#c........c#
#####++#####
```

`S`: the mall's sign above closed revolving doors, with some of its letters dark. No fight. The sign stays at the top, so this may only be
mirrored left to right.

### Promenade, 36 × 20 m

Two galleries along a strip of water, joined at both ends and by a bridge.

```text
##++################
#..................#
+.........1........#
+..................#
#..................#
#...WWWWW..WWWWW...#
#...WWWWW..WWWWW...#
#..................#
#..................+
#....2........3....+
#..................#
################++##
```

**The fight:** whoever is ranged stands on the other side, in plain sight, and there are three ways over. The bridge is the shortest,
and 4 m wide. The way in and the way on should be in different galleries, so that everyone has to cross once.

### Boutique, 20 × 18 m, a side room

An L with two rows of clothes racks and a chest in the changing room.

```text
############
######c.$.c#
######.....#
######..3..#
#c.....#####
#..........#
#.1.RR.RR..#
#..........+
#...RR.RR2.+
#..........#
#GGGG++GGGG#
```

`R`: clothes racks, lower than a player. `G`: the glass front, also low, so the camera sees in, and so do players before they
enter. It has to stay at the bottom, so this may only be mirrored left to right.

**The fight:** close and crowded. About eight mannequins stand around, and a few of them have bags.

### Trolley bay, 32 × 22 m

Three lanes between rows of parked trolleys, with a gap in the middle of each row.

```text
########++########
#c..............c#
+.......1........+
+................+
#.TTTTTT..TTTTTT.#
#................#
#2..............3#
#................#
#.TTTTTT..TTTTTT.#
+................+
+.......4........+
#c..............c#
########++########
```

`T`: parked trolleys, pushed into each other. The lanes have to run across the screen, so that players see who comes along
them. So this may be mirrored or turned upside down, but not by a quarter.

**The fight:** Strays roll along the lanes, so a lane is a bad place to stand and the gaps are good ones. Groups 2 and 3 have
the middle lane between them. The parked trolleys stay parked. Nobody believes that at first.

### Food court, 28 × 22 m

A wide floor with four islands of tables, and counters along the back.

```text
#######++#######
###KKK....KKK###
##............##
#..2........3..#
#...TT....TT...#
#...TT....TT...#
+..............+
+......1.......+
#...TT....TT...#
#...TT....TT...#
#..............#
##c..........c##
#######++#######
```

`T`: round tables with fixed stools. `K`: counters.

**The fight:** the crowd. All three groups wake at once, from three sides, and there is space for large skills. The
middle is free and is the worst place to be.

### Atrium, 36 × 22 m, the landmark

A ring around a black pool, under the broken skylight.

```text
#########++#########
#c..............UU.#
#........1......UU.#
#..................#
#....WWEWWWWEWW....#
#....WWEWWWWEWW....#
+....WWWWMMWWWW....+
+.2..WWWWWWWWWW..3.+
#..................#
#..................#
#........4.........#
#c................c#
#########++#########
```

`M`: where a shaft of moonlight falls on the water. `U`: an escalator that goes up and ends in the air.

**What one remembers:** the moonlight, and two escalators whose steps glow green under water. A potted palm hangs upside
down from nothing. The mannequins along the railing all look towards the boss.

**The fight:** players choose a way around. Groups 1 and 4 see each other across the water. Four players can split up and
still see one another. One player can run in circles, which is allowed.

### Landing, 24 × 20 m [new: waves]

A floor in front of dark water, and two escalators that come up out of it.

```text
##############
#WWWWWWWWWWWW#
#WWEEWWWWEEWW#
#WWEEWWWWEEWW#
#WWEEWWWWEEWW#
#..1......2..#
#............#
+.....3......+
+............+
#...P....P...#
#c..........c#
######++######
```

`P`: planters with dead palms. The water has to stay at the top, where players see furthest, so this may only be mirrored left to right.

**The fight:** the room is empty. Four seconds after someone walks in, the left escalator starts to move, for the first time in
decades, and brings up group 1, standing in line and holding the handrail. Then the right one brings group 2. Group 3
comes last, on both, and goes for the middle. The green steps light up 2 s before each. Players can wait at the top and
greet them. The doors stay open.

They count as monsters only once they step off, so nobody fights on the stairs.

### Tea window, 16 × 8 m, the quiet room

A dead end with one lit window.

```text
###GGGG###
#c..BB..c#
#........#
+........+
+........+
####++####
```

`G`: the shop window. `B`: a bench in front of it. The window has to stay at the top, so this may only be mirrored left to right.

**No fight and no chest.** Behind the glass, three mannequins sit at tea, and one has a lampshade for a head. There is one
more cup on the table for each player in the rift. Nobody says so. The lampshade glows pale cream, paler than anything else there.

### Fountain Court, 36 × 22 m, the arena

The diva's fountain stands at the back of a half-round floor, in black water.

```text
####################
###WWWWWWFFWWWWWW###
##WWWWWWFFFFWWWWWW##
#WWWWWWWF*FFWWWWWWW#
#.......FFFF.......#
#..................#
#..................#
+..................+
+..................+
##................##
##................##
###c............c###
#########++#########
```

`F`: the fountain, 8 m wide. It has to stay at the top, so this may only be mirrored left to right.

**Why she stands at the back:** nobody can get behind her, where they couldn't be seen. From the bottom door it is about 14 m to
the fountain's rim, so she stays on the screen, or very nearly.

**The floor is part of the fight.** It is a chessboard of fields of 4 × 4 m, two cells each way, with a nozzle in each: round grates
and star-shaped ones in turn. See section 6.

### How a rift strings them together

```text
Entrance - A - B - Atrium - C - Landing - Fountain Court
               |            |      |
            Boutique     Boutique  Tea window
```

- **A, B and C** are the promenade, the trolley bay and the food court, in any order.
- **Seven rooms on the way instead of ten,** as they are larger. They hold three or four groups each instead of about two, so a rift
  should still come to about as many monsters, experience and loot. `npm run numbers` will tell.
- **Two to four side rooms:** always the tea window, and one to three boutiques off any of A, B and C.
- **Loops are inside the rooms,** around water, tables and trolleys. So this place needs none between rooms, and nobody can skip
  one.
- **Side rooms hang where there is space,** also off the atrium or the landing, rather than at the rooms named above.

## 4. The kit

**Built,** apart from the second set. `npm run models:wetfield` makes it, from `scripts/wetfieldWalls.py` and `wetfieldProps.py`. What changed:

- **All colours are paler than in the pictures' brightest parts.** The light in a rift makes them stronger, and the first try looked like an
  arcade. For the same reason a tileset may colour the light around everyone, `air`, which is warmer here than in the harbour.
- **The slabs lie straight, and large shards of light and dark go over many of them.** The shards are what makes the floor look like the pictures'.
- **The steps of the atrium's stairs glow only under water,** in the colour of the design. Above it they are dark, as green belongs to the Bloom.
- **The columns have short tubes** at two sides, so that one of them always faces the camera.
- **The parked trolleys stand two abreast,** as one row was too thin to be a wall.
- **The tea window has no ceiling,** or the camera wouldn't see who sits there. It has no wall in front of it either, so its neon hangs behind.

**First set: four walls, twelve props and a ground.** It is enough for the promenade, the boutique, the trolley bay, the food
court and most of the atrium and the landing. Sizes and limits are those of `drownedHarbour.md`: walls 2.3 m high and up to 250 triangles per 2 m.

**Walls, in order of need**

1. **Tiled wall,** 2 m: dusty rose and grey-lilac slabs. The plain one, for any side.
2. **Dark shop front,** 4 m: a window with nothing behind it, and a mint band above.
3. **Roller shutter,** 2 m: closed, or stuck a hand's width above the floor.
4. **Neon wall,** 4 m, towards the camera only: one bent tube, pink or mint. Rare, so that two are never in view.

**Props, in order of need**

1. **Glass railing,** 2 m, with the edge of the pool below it. Everything depends on it.
2. **Column** with a neon tube along it. The usual pillar.
3. **Planter** with a dead palm.
4. **Way lamp and side lamp:** neon on a post. Two hot pink arrows above each other lead on, and a blue-violet ring marks a side room.
5. **Escalator,** 4 × 6 m, going down into the water. The one in the atrium is the same, cut to 2 × 4 m.
6. **Mannequin** with empty hands, in three poses.
7. **Clothes rack,** 4 × 2 m, half empty.
8. **Parked trolleys,** a row of 4 m that can be put end to end.
9. **Table island,** 4 × 4 m: two long tables with fixed benches, for two dozen people.
10. **Counter,** 2 m, with trays.
11. **Low glass front,** 2 m, for the boutique.
12. **Fallen bags,** for corners. One of them has a smaller bag in it, which has a smaller bag in it.

**Ground:** large calm tiles of about 2 × 2 m, in greyed rose and grey-green, no brighter than the harbour's slabs, because
the mannequins are white. A darker band follows the walls, and the tiles are wet enough to mirror the neon. Growth is green
along the edges, as in the harbour, whose glowing growth is used again.

**Second set, for the arena:** the fountain with its basin, the two kinds of grates, and a loudspeaker.

**Can wait:** the sign, the tea window and its bench, the escalator into the air, the upside-down palm, the moonlight, a wall with a lift
that only has a button for down, and a photo booth with somebody's feet under the curtain.

**Colours of light:** the neon that is only decoration is pale pink and a greenish mint, and weak. Hot pink and blue-violet are for the signs (the
user, 2026-12-27, instead of the gold and blue of the harbour), which also differ in brightness, height and shape, for people who don't see colours well. White and light blue were tried too: the white looked like any
other lamp, and the blue like the mint. The peach tubes in the mood picture are left out, as they are too close to danger.

**Brightness:** the mall is as bright as its concept pictures, and about twice as bright as the harbour, by `air` in its tileset. Shadows and
black water are what is dark. The floor is a grey lilac with little rose in it, so that red warnings stand out.

## 5. The mobs

**Built,** and they live in Wetfield, from the levels below. The terminal's `spawn browser`, `spawn stray`, `spawn vendling`
and `spawn floorModel` bring them. The numbers here are those of level 1, and the code has the final ones: a file for each in
`src/content/actors`, and one for each skill in `src/content/skills`. What is warned of deals what `warnedAttacks.ts` says, see `balance.md`.

Only these live here, and none of the harbour's. As today, at most three kinds share a rift.

| Mob             | Role             | From level | Health | Compare                 |
| --------------- | ---------------- | ---------- | ------ | ----------------------- |
| **Browser**     | in front, 1 to 3 | 1          | 90     | Grunt, a little tougher |
| **Vendling**    | ranged, 1 to 2   | 1          | 65     | Spitter                 |
| **Stray**       | charger, 1       | 2          | 130    | between Grunt and Brute |
| **Floor Model** | heavy, 1         | 4          | 250    | Brute                   |

### Doorbuster, the crowd at the doors

- **A swarm of 8 to 12** from level 1 on, as the halls felt empty. Before level 4 only in one hall and in some special packs, as the
  first rifts were far too crowded (2026-12-27), and later at most one swarm in most halls. Thin, with one large paper bag each, 22 health and 2 damage.
- **They run in bursts and freeze in between,** each in a pose from a shop window. Asleep, they stand among the mannequins.

### Browser, the mannequin with too many bags

- **Left alone,** it stands like a display, beside the mannequins of its room if there are any, and looks where they look. It wakes when
  someone is 7 m away, later than others do. Awake, it leans forward and slides on its stand, bags dragging.
- **Basic attack:** it swings its bags, for 6. No telegraph.
- **Special, Everything Must Go:** once, at half health. It lifts both arms for 0.9 s with a circle of 3 m on the ground, spins once
  and lets go of everything, for 37. Without its bags it is a third faster, hits a third less hard, and reaches out with empty hands.
  If it is stopped on the way it still has its bags, and tries again.
- **What players do:** step out, or finish it before it gets there.

### Stray, the trolley on thin legs

- It trots like a dog, comes from whichever side of someone is closer, and lies down when nothing happens.
- **Basic attack:** a shove with the basket, for 8. No telegraph.
- **Special, Checkout:** it folds its legs until it stands on its wheels, for 0.8 s, with a lane of 2 × 10 m on the ground, which
  ends at whatever would stop it: walls, railings, trolleys, tables. Then it rolls. Everyone in the lane is bumped for 9. The first one is scooped up, carried to the end and tipped out
  there for 24. They can use skills meanwhile, and one that moves them gets them out. A mount is carried with its rider.
- **What players do:** step aside, or dodge out of the basket. If it hits a wall, a railing or a rack, or is pushed, it falls over and
  lies there for 2 s with its wheels in the air. Thrown into the air, it only lets go.

### Vendling, the vending machine with one eye

- **Role:** the one at the back, who makes players leave the crowd to get it. It keeps 6 m away, is slow, and is nearly helpless
  when someone reaches it. Across water it is safe from swords, which is why every room with a ranged group behind water has a way around.
- **Attack, the shaken can:** it rolls a can to about 1.5 m in front of someone, where it hisses for 0.9 s and bursts, for 18 within
  1.8 m. Whoever walks into it first kicks it 4.5 m away from themselves, and there it knocks monsters back by 2 m and interrupts them,
  without hurting anyone. As it stops short, walking on kicks it back to where it came from. Over water and railings it is tossed.
- **Special, Refreshments:** it is not an attack, and only comes after someone near it was hurt. Its eye shuts for 1 s, something clunks,
  and a tin rolls out 2 m in front of it, or to the first railing. The closest monster that has lost a tenth of its health walks over and drinks it for a
  quarter of its health. A player who steps on the tin first gets the drink instead. At most one tin per Vendling, every 8 s, and
  each lies there for 9 s. Vendlings and bosses don't drink.

### Floor Model, the one addition

The three have nobody heavy, whose blow is worth stepping away from. This is a sofa bed from the showroom: three seats
wide, faded coral, on four short wooden legs, the plastic cover still on. Its outline from above is like nothing else here.

- **Basic attack: none,** like the Brute. It waddles up to someone and does its one thing.
- **Special, Unfold:** it rears up for 1 s, with a cone of 4.5 m on the ground in front, and slams down as a bed, for 40. Then it needs
  1.5 s to fold itself up again, which is the moment to hit it.

### Together

- **Browsers hold players in place, and Strays open a lane through them.** A pack has one Stray at most, so that two lanes
  rarely cross.
- **The Vendling's tin gives a brawl a goal.** Everyone wants the same spot on the floor.
- **The Floor Model takes space.** While it is unfolded, Strays that roll into it fall over.

## 6. The diva

**The Fountain Diva**, about 5 m tall. She is sad and grand, and glad that somebody finally came. All her warnings follow the
music, but nobody needs to hear it: whatever is heard is also seen.

### The beat

At 120 BPM a beat is 30 ticks, a bar of four beats is 2 s, and a phrase of four bars is 8 s. Every warning begins on a beat, and
every hit lands on one. The same attack always has the same warning time and the same instrument.

| Attack          | Warning        | Lands on                      | Damage, of a player's health |
| --------------- | -------------- | ----------------------------- | ---------------------------- |
| Fountain fields | 2 beats, 1 s   | beat 1                        | 30%                          |
| The hem         | 3 beats, 1.5 s | beat 4                        | 57%                          |
| Call and answer | a bar, 2 s     | the beat on which it was sung | 30% each                     |
| Spotlight       | a bar, 2 s     | beat 1                        | 30%                          |
| The grand turn  | a bar, 2 s     | beat 1                        | 60%                          |

No two of them that follow each other come to a full health bar, which `warnedAttacks.test.ts` holds. In the first three rifts all of them take less.

### Overture, 8 s

She is a statue, and the fountain is dry. When someone comes within 13 m, the galleries light up, one tube per beat. The jets rise. She
lifts her head. Nothing hurts yet.

### First verse: the fountain show, 100% to 65%

- **Fountain fields.** The round grates light up mint, and on beat 1 water shoots out of all of them. In the next bar it is the
  stars' turn, in pink. So players step one field over every 2 s, and in between fight as they like.
- **The hem.** In the last bar of a phrase, the arms at the bottom of her gown lift and slap down, up to 5 m from the fountain. Melee
  steps back for a beat and returns. The fields rest in that bar.

### Chorus: call and answer, 65% to 30%

She lowers three loudspeakers onto the rim: left, middle and right. Each has a third of the arena in front of it, as a cone.

- **For one bar she sings four notes,** and with each a loudspeaker lights up, such as left, left, middle, right. The cones
  stay outlined on the ground.
- **In the next bar they answer** in the same order, on the same beats, and each blast fills its cone. Whoever watched knows
  where to stand. The song never goes straight from left to right or back, so the next safe place is always one step away. Then there are two bars to fight in.
- **The loudspeakers can be broken [new],** each with about 8% of her health. A broken one stays silent: its third is safe, **and
  its instrument is gone from the music.** Good players hear the song get thinner because of them. Her first note always goes to one
  that is left, so no phrase is without an answer.
- **With all three broken, nothing answers her any more.** What is left of that phrase is free to fight in, and the cones never come
  back. From the next phrase on until the encore she lets the fountain play as in the verse, so she is never without anything to do.
- The fountain fields rest in this part, as long as a loudspeaker is left. One group of Browsers comes in late.

### Encore: the dance, below 30%

**All light goes out, and the music stops for a bar.** Then one spotlight. She steps down from the fountain, on all the hands of her
gown.

- **She moves on the beat,** in long glides of a bar each, and stays within 8 m of the fountain, so that little of the arena is
  hidden behind her.
- **Spotlight.** A circle of 2.5 m follows one player for two beats, then stands still for two, and on beat 1 a jet comes down there. With more
  players it goes from one to the next, so each has a solo.
- **The grand turn.** Once per phrase her gown opens to 6 m all around, and she spins. It is her largest hit.
- **Only one colour of fields is left,** once per phrase.

**The end:** she dies at once, whenever that is, and the last chord falls on the next beat. It is quiet. Then somewhere up in the
gallery, one pair of plastic hands claps.

### Alone and with four

- **Alone** everything works, as nothing needs a second player. Every spotlight is yours, but it comes once per phrase.
- **With four** the fields and cones are the same, and her health grows as it does for every boss. The spotlight comes every other bar.
  The group can share the loudspeakers or break one together, and whoever has the spotlight carries it away from the others.

### Length

About 90 s with fitting gear, so about 2,200 health at level 1, by the 25 damage per second in `balance.md`. The budget there says 40 to
60 s for a boss, which is only two or three phrases per part. A part begins once the phrase is over in which her health passes the mark, so
at most 8 s later, and a song is never cut off in the middle. Whoever is very strong skips to the last part they have reached.

### What the composer needs to know

- 120 BPM, in four-four time. Each part loops in phrases of four bars: overture, verse, chorus, encore, end.
- A bar of transition into the chorus. A bar of silence before the encore.
- **Chorus:** the left, middle and right instruments as stems of their own, so that they can fall silent.
- One short sound for each attack, in the key of the song.

## 7. What it needs, and what to decide

### New code, the most important first

1. **Rooms drawn as plans.** Done (TASK-137).
2. **Water in a rift.** Done, see `docs/decisions.md`.
3. **More than one memory.** Done: places by chance, each once at first and never the same twice in a row.
4. **A song that the server owns,** and attacks that start on its beats.
5. **Boss phases,** with a boss that stands still first and walks later, and loudspeakers as targets of their own.
6. **Monsters that arrive in waves.** The other smaller things, the lane and the tin, are built.

**Two things to watch:**

- **Her random modifiers.** Bosses can roll Frenzied, which makes them faster as they lose health, and would pull her off the
  beat. She needs a list of her own.
- **She hides players behind her** in the encore, as the Unhugged does (TASK-80). A fix there helps here.

**Sounds that are missing:** neon that hums and sometimes ticks, a distant escalator that tries to start, a shutter that rattles in its
frame, water in a large room, footsteps on wet tiles, and music from a loudspeaker two halls away. Until then its ambience is drops, a low
rumble and water, from the harbour's sounds.

### Questions for the user

1. **What is it called?** Wetfield, decided.
2. **Is the story right?** Yes (2026-12-26). The people got out, and the Bloom took the mannequins for people and gave the lost voice a body.
3. **May the diva take 90 s,** and does the song suit you: three instruments that fall silent one by one, and a bar of silence?
4. **Should hitting on the beat give players anything?** I would say no at first: the beat tells them where to stand, and their skills stay theirs.
5. **How does a rift become the mall?** By chance. The first rifts show every place once, and no place comes twice in a row
   (2026-12-26).
