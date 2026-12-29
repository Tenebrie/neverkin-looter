# Outfits

Base items come in outfits: pieces with one name prefix, one look and one leaning of stats, so that
gear a player makes or finds early on matches instead of looking like a clown. They are not sets:
wearing several pieces gives nothing extra, but for the implicits that some of them have, see Implicits. Uniques and curios are where single items get a story.

**Regular items have no flavour text** (the user, 2026-12-25). Only uniques, curios, weapons from level 8 and a few odd
pieces do, such as the Emitter Belt: a line has to tell a story of its own, never what the item is made for.

Later, crafting makes outfit pieces, and gear is improved rather than thrown away: moving affixes,
adding them, raising the item level within its base's limits. See TASK-10 on the board.

## Slots by level

Like other games of the kind, not every slot comes at once. Fewer slots early means fewer items to
work around while levels go quickly. Levels don't open slots yet, so for now this only says which
pieces exist.

- **Levels 1–10:** chest, gloves, legs and feet. Briar has no legs: her back takes their place (the
  user, 2026-12-21), with a piece of each outfit made for a deer's back, and she wears hoof pieces on
  both pairs of hooves.
- **Hooves are their own kind of item.** Shoes fit feet and hoof pieces fit hooves; each outfit has
  both. Uniques and curios for the feet fit both. Hoof pieces take 2×2 cells in the bag, as shoes
  do.
- **Hats** come with every outfit. The first ones had none until 2026-12-28, when the players asked for more of them. The
  Pointed Hat drops beside them.
- **Belts** came with the second outfits, from level 8. Before that, a few single ones drop. **Later:** more outfits with more striking looks towards level 50
  and beyond.

## Numbers

**Clothes have one or two base stats, never more** (the user, 2026-12-25). The first is what the piece is for:
armor, evasion or barrier, or move speed on feet and hooves. The second is anything else, and is smaller in the
tooltip, like a weapon's attack speed. Whatever else a piece gives is an affix. A test holds every item to it.

An outfit has a statline for its whole set of pieces, shared out by slot: chest 45%, legs 35%,
gloves 20%. A back piece takes the legs' 35%. These are first numbers for levels 1–10, in the range
of the base items already in the game. Pieces get whole points, tenths of health recovery and
hundredths of shares, and what is left over goes to the largest remainder, so that each body's
pieces add up to the whole outfit. `defineOutfit` does the sums.

**A hat gives another 20% of the whole outfit,** on top of those shares, at any level.

**Feet and hooves give move speed, and nothing else:** 5% for shoes and for each hoof piece. Briar wears
two pairs, so she gets twice as much: that is part of the point of having four legs. Later, affixes
on them always include move speed, and a player may give up some of it for another stat of
equal worth, such as 10% speed, or 5% with some damage.

**Clothes never give attack damage or spell power** (the user, 2026-12-28), as those who fight wore nothing else then. They give Might, Precision, Haste and
the like instead, which suit every class and weapon. Power comes from the class and its weapon.

**From level 8 on, each outfit follows one of the first** (`follows` in `defineOutfit`), and gives what that does, grown
as in `defineHigherBase.ts`. Its belt gives another 15% of the whole outfit on top. The first outfits and
plain clothes stop dropping then. Those that give resistance or alignment go on, as neither grows with levels, and so
does patchwork, which the curio dealer asks for.

## The first outfits, levels 1–7

Each has a sentence about its look, which goes before every piece's `image.alt` when its picture is
drawn, so that the pieces look like one outfit.

### Bartender's

Smart, and able to handle trouble at closing time. **Armor and Might.** Whole outfit:
armor 10, Might 12.

Look: dark charcoal and wine-red cloth with brass buttons and fittings, neat and well kept but
mended.

- **Bartender's Flat Cap** (hat): soft charcoal wool in eight panels, one of them replaced in wine-red, with a wine-red band
  and a brass button, worn a little askew.
- **Bartender's Waistcoat** (chest): a brocade waistcoat with a brass bottle opener on a watch chain.
- **Bartender's Sleeve Garters** (gloves): elastic garters with brass clasps that keep the sleeves
  out of the drinks, worn over rolled-up white sleeves.
- **Bartender's Slacks** (legs): pressed black trousers, a little shiny at the knees.
- **Bartender's Work Shoes** (feet): polished black shoes, resoled with non-slip rubber.
- **Bartender's Portable Bar** (back): a saddle with bottles in wire holders, a folding counter, a
  brass rail and a little brass bell.
- **Bartender's Hoof Covers** (hooves): felt covers with brass buckles, so the wearer doesn't
  clatter on the bar floor.

Later: **Bartender's Apron** (belt).

### Dredger's

The workers who keep Veridian, built on the drained floor of Dogger Bank, from sinking into the mud
that seeps under the Dykewall. **Armor, and health.** Whole outfit: armor 16, health 15.

Look: thick oilskin and heavy rubber in muddy yellow and grey-green, with steel rivets, caked with
dried mud. (Straps and buckles in the look turned the gauntlets, boots and hoof guards into bags.)

- **Dredger's Sou'wester** (hat): a yellow oilskin rain hat, a gutter at the front and a long flap over the neck, riveted.
- **Dredger's Oilskin** (chest): a heavy oilskin smock with a hood down and a steel-buckled harness.
- **Dredger's Gauntlets** (gloves): thick rubber gloves up to the elbow, the fingers worn smooth.
- **Dredger's Waders** (legs): chest-high rubber waders held up by braces, patched at the knees.
- **Dredger's Boots** (feet): steel-toed rubber boots with deep treads full of mud.
- **Dredger's Barding** (back): a heavy rubber cover for the back and hindquarters, riveted.
- **Dredger's Hoof Guards** (hooves): rubber sleeves strapped over the hooves, with wide steel soles
  that keep the wearer from sinking.

### Lineworker's

The people who climb the patched power lines between towns. **Barrier and Ferocity.**
Whole outfit: barrier 14, Ferocity 36.

Look: orange insulated canvas with reflective strips, copper fittings and rubber insulation.

- **Lineworker's Hard Hat** (hat): scuffed orange, ridged along the top, with a reflective strip, a faded warning sticker, and
  a lamp whose cable runs to a battery at the back.
- **Lineworker's Jacket** (chest): an insulated orange jacket with reflective strips and a coil of
  copper wire clipped to one shoulder.
- **Lineworker's Gloves** (gloves): thick rubber-and-leather insulating gloves with high cuffs.
- **Lineworker's Trousers** (legs): canvas trousers with a tool loop and padded knees.
- **Lineworker's Climbing Boots** (feet): leather boots with steel climbing spikes strapped to the
  insides.
- **Lineworker's Cable Saddle** (back): a saddle pad with a coil of copper cable and tool loops.
- **Lineworker's Hoof Spikes** (hooves): steel climbing spikes on leather straps, made for hooves.

### Courier's

Fast on the broken roads between city-states. **Evasion, and haste.** Whole outfit: evasion 12,
haste 12. With the hat, each charge takes 14 off a hit.

Look: patched technical fabric in faded teal and black, bright reflective tape, a little mud.

- **Courier's Cycling Cap** (hat): small, faded teal and black, reflective tape over the middle, the peak flipped up.
- **Courier's Windbreaker** (chest): a thin, many-times-patched windbreaker with a phone mount on the
  chest strap.
- **Courier's Grip Gloves** (gloves): fingerless cycling gloves with padded palms.
- **Courier's Leggings** (legs): patched running leggings with knee guards and a phone strapped to
  the thigh.
- **Courier's Runners** (feet): worn running shoes, their soles glued back on.
- **Courier's Panniers** (back): delivery bags on each side, reflective tape, a parcel on top.
- **Courier's Hoof Wraps** (hooves): padded wraps with reflective tape, for long distances.

### Gardener's

The people who grow food on roofs, in tunnels and in old car parks. **Armor and Tempo.**
Whole outfit: armor 10, Tempo 12.

Look: undyed linen and straw, earth-stained, with seed pockets and twine.

- **Gardener's Straw Hat** (hat): wide and woven, frayed at one edge, with a green ribbon and a flower that is still alive.
- **Gardener's Smock** (chest): a loose linen smock with many seed pockets, a sprig of herbs in one.
- **Gardener's Gloves** (gloves): soft leather gardening gloves, stained green at the fingertips.
- **Gardener's Skirt** (legs): a long, practical linen skirt, hitched up at one side with twine.
- **Gardener's Clogs** (feet): wooden clogs with a painted flower, crusted with soil.
- **Gardener's Baskets** (back): woven baskets on a linen pad, full of seedlings and herbs.
- **Gardener's Hoof Socks** (hooves): knitted woollen socks for hooves, with a leather sole.

### Gala

What was left of the last great parties of the 2070s, worn by people who never stopped going.
**Barrier, and Precision.** Whole outfit: barrier 13, Precision 12.

Look: deep violet and black silk and velvet with fine LED thread that still lights in patches, a
little frayed.

- **Gala Fascinator** (hat): a tilted disc of violet velvet embroidered in glowing thread, with one long curved plume.
- **Gala Gown** (chest): a fitted velvet bodice with a silk overlay, LED thread along the neckline.
- **Gala Gloves** (gloves): long silk opera gloves, one with a burn mark at the wrist.
- **Gala Skirt** (legs): a floor-length silk skirt, cut off at the knee for running, the cut edge
  frayed.
- **Gala Heels** (feet): satin heels with the heels sawn down to something one can fight in.
- **Gala Caparison** (back): a velvet drape down to the knees, its hem embroidered in glowing
  thread. The deer's ball gown.
- **Gala Hoof Ribbons** (hooves): velvet ribbons tied around the hooves, with tiny LED beads.

## The outfits from level 8 on

What each piece looks like is in its file in `src/content/outfits`. All have eight pieces: hat, chest, belt, gloves, legs or back, and
feet or hooves.

- **Tidewarden's** (after Bartender's: armor and Might): the guards of the Dykewall and the harbours. Navy wool, brass buttons, a lantern
  at the hip, and signal flags on the saddle. The Tidewarden's Sabre was theirs already.
- **Stargazer's** (after Gala: barrier and Precision): from a planetarium that kept its shows going. Midnight velvet with glowing stars,
  and an orrery for a hat.
- **Diver's** (after Dredger's: armor and health): those who patch the sea side of the Dykewall. Canvas, rubber and copper, a diving helmet, and
  air tanks on the saddle.
- **Stormchaser's** (after Courier's: evasion and haste): people who drive towards what everyone else drives away from, and sell the
  weather report. Flying leather, sheepskin, goggles, and a weather station on the saddle.
- **Welder's** (after Lineworker's: barrier and Ferocity): those who hold the Dykewall together. Scorched leather, blued steel, a mask with
  a glowing window, huge gauntlets, and gas bottles on the saddle.
- **Beekeeper's** (after Gardener's: armor and Tempo): they keep the last bees of the city on its roofs. Cream canvas with patches of
  honeycomb, a straw hat wider than the shoulders with a net all around, and hives on the saddle.

**From level 12 on,** in `THIRD_LEVELS`. Rifts end at 10, so these drop nowhere yet and aren't in the collection. `give` makes them:

- **Falconer's** (after Welder's, but with evasion: evasion and Ferocity): they fly their birds from the tops of the pylons. A red coat in long tails, a mantle
  of raven feathers that is larger on the left, a plumed hat, one huge glove with bells, and a hooded falcon on the saddle.

**Each of Might, Precision, Haste, Ferocity and Tempo has one outfit** (the user, 2026-12-28), and Dredger's is for whoever wants only to survive.

**What only one arm wears** goes into `leftUpperArm`, `leftLowerArm` and their counterparts in a garment's `add`. Feathers on the upper arms
move along with them, so that a raised arm lifts the mantle rather than coming through it.

**To look at an outfit without the game:** `npm run bodies:sheet -- humanWarden,dryad --wears falconersOutfit`, and in a move
`npm run moves:sheet -- overhead --weapons +sword --wears falconersOutfit`.

## Implicits

Agreed with the user on 2026-12-28.

- **An implicit belongs to one piece of an outfit, and says how many pieces of that outfit it needs, its own included** (the user, 2026-12-29). So nobody wears the Falconer's Glove for the falcon alone, and the falcon
  has a glove to land on. Which others is up to the player. With six slots for clothes, two outfits can be combined.
- **An outfit can have several,** each on another piece and with a number of its own. One that needs 1 works by itself.
- **The same on several pieces adds up,** as with the Welder's.
- **Two that would be broken together go on the same slot** (the user), so that they can't be worn at once. Nothing else has to forbid it.
- **Good ideas only,** and none before there is one. It makes one want to try something, rather than adding to what one does anyway.
- Pieces of every level count, so the same outfit at level 21 goes on with it.
- **A flat amount grows with the item level,** as power does, from the level at which its outfit begins to drop, see `docs/progression.md`: 5 health a
  second at level 8 are 7 at 12 and 11 at 20. Percentages, durations, distances and counts stay the same. Each implicit says which it is (`isFlat`), and `getImplicit` is the one
  place that works it out. Affix Power doesn't raise it, and it doesn't count towards rarity.
- **Each pair of hooves is a piece,** as Briar wears two.
- **Unarmed** is without a weapon in any hand. What isn't a weapon may be there.
- **To see what is missing:** `itemworkshop` has all outfits by their stats and implicits, under `Outfits`.
- **What is seen of it** is `vfx` beside its other parts (`WornVfx`), which any affix can have. Every client knows it from what someone wears, so others see it as well.
- **How it is written:** `implicit` on its piece in the outfit's file, with what affixes can do (`AffixEffects`), how many `pieces` it needs and its value. The
  rule about the pieces is in `wornAffixes.ts`, and nothing else has to know about a new one. What makes more of an implicit, such as a talent that has it count
  twice, raises its value there, in `workOut`, which tooltips, stats and reactions all go by.

**Built:**

| Outfit           | Piece        | Needs | Implicit                                                                                                         |
| ---------------- | ------------ | ----- | ---------------------------------------------------------------------------------------------------------------- |
| Welder's (8)     | Gauntlets    | 3     | Unarmed: gain 12 Attack Damage (the user)                                                                        |
| Welder's (8)     | Boots        | 3     | The same                                                                                                         |
| Welder's (8)     | Hoof Caps    | 3     | Half of it on each pair of hooves                                                                                |
| Beekeeper's (8)  | Veil         | 3     | Bees sting whoever hits you: as much Poison Buildup as 4 of your hits                                            |
| Tidewarden's (8) | Lantern Belt | 4     | Twice your light radius, and enemies within 5 m are Blinded (the user)                                           |
| Diver's (8)      | Helmet       | 4     | You are Underwater. Enemies within 6 m run out of air in 4 s, and then lose 5 health every second (the user)     |
| Stargazer's (8)  | Hoof Rings   | 4     | Hooves that wear them leave a trail of stars. Only to look at (the user)                                         |
| Stargazer's (8)  | Orrery       | 4     | Five stars orbit around you. Each explodes at whoever it touches for 14 Astral damage, and grows back (the user) |

**Ideas from before,** each for three pieces:

| Outfit            | Piece    | Implicit                                                                         |
| ----------------- | -------- | -------------------------------------------------------------------------------- |
| Skater's (12)     | Skates   | Your first attack after a dodge doesn't slow you down                            |
| Watchmaker's (12) | Eyepiece | Every 12th hit is critical                                                       |
| Conductor's (12)  | Gloves   | Combos need one light attack less before the heavy one                           |
| Strongman's (16)  | Belt     | The last strike of a combo comes twice (the user, who didn't say on which piece) |

**The user's own, from 2026-12-29.** They say how many pieces each needs, with the one that has it. In brackets is what they said about how it is meant.

| Piece                       | Needs | Effect                                                                                                                                     |
| --------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Falconer's Glove            | 4     | A falcon accompanies you. Once every 10 s, your next skill marks a target for it to strike                                                 |
| Falconer's Cadge            | 1     | Your falcon rests on your back between combats                                                                                             |
| Stormchaser's Flight Jacket | 4     | Infuse your wings with lightning: a movement ability leaves Static on all enemies near where you land. If you are no Sirin, gain Wing Flap |
| Stormchaser's wing piece    | 4     | Your Wing Flap gains an additional charge                                                                                                  |

- **The falcon** flies around in some way and needn't always be on the screen. It goes to the marked target, strikes once, and comes back. Two of them, if the glove counts twice, as by a talent of humans.
- **On the cadge** it lands a while after a fight. Without the rest of the outfit, it just sits there always.
- **Blinded** is a chance to miss an attack: 25% for each hit, and half of that for those who are heavy, bosses among them, as their attacks are few and meant to be dodged. It ends 1 s after
  they get away from the light.
- **The lantern's light is an area in which the picture itself is warmer and brighter** (the user), `WornVfx.aura`, as a lamp hardly shows in bright rooms. It reaches as
  far as the lantern blinds. Of two that overlap, the stronger counts. The terminal's `tune aura.strength`, `aura.warmth` and `aura.reach` change it.
- **Losing oxygen** is a buildup, Suffocation, and deals damage over time once it is full: "It's not much, but against a giant pack it could be real good." It has no
  damage type, and nothing makes it stronger or resists it. Those with a title hold their breath twice as long. Two wearers take the air twice as fast, but no more health.
- **Underwater** has the look `deep` on the screen of whoever wears it, `WornVfx.look`, but weaker (`underwater`), as warnings and enemies at the edges have to stay readable.
  A look that the player chose goes before it.
- **Wing Flap** is the movement ability of the Sirin, which doesn't exist yet. Others get it with wings of light instead of real ones.
- **The Orrery's stars** follow from the time and from whom they circle, in one function that the server and the picture both ask (`orbitingStars.ts`, `WornVfx.orbit`), so
  nothing is sent about them. One that burst is a hidden buff on the wearer, which lasts between 3 and 5.4 s, differently for each star, so that they come back one after another.
- **The trail of stars** is only to look at, and comes from each pair of hooves that has them. The stars stay where a hoof came down: `starSteps` as
  `WornVfx.mark`, which works for whatever is worn on feet.
- **Welder's** on more than the gloves, as "it's not just gloves one fights with :P". Its numbers have to come down: "it's quite OP right now."

More heavy attacks hardly deal more with one weapon, as they take 1.7 times as long for 1.8 times the damage. With two, where a heavy attack uses both, light, heavy, heavy deals 23% more than light, light, heavy.
That is worked out, not measured.
