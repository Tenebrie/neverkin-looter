# Changelog

What changed in Entailorment, for those who play it. The game shows the same list: type `changes` into its terminal.
What is a surprise isn't in here.

## Current

### 2026-12-28

#### Skills

- Weapons now have a light and a heavy attack of their own. Skills that use your weapon are combos of the two, so they change with whatever you hold.
  - Try: Take the same skill through a sword, a spear, a pistol and a staff
- With two weapons, light attacks take turns, and a heavy attack uses both at once. Each has its own speed, damage type and alignment.
- Two weapons no longer attack 30% faster. Their heavy attacks hit twice instead, which is the honest way.
- Aerial Slam uses your weapon: two light attacks, then a heavy one that throws enemies up. With two weapons, both slam at once.
  - Try: Two cutlasses, which used to deal as much as one and now deal about half as much again
- Fabulous Draw uses your weapon, and its third attack is a heavy one that also sets off the card in it
- 52 Pickup uses your weapon: every light attack spends a card, which goes off at the first enemy hit.
- Judgement is a heavy attack with your weapon. If it hits nobody, 75% of the cooldown comes back.
- Ribbon Lash uses your weapon: light, light, heavy. A light hit ties one ribbon and a heavy one two, and the ribbon hangs on the blade or flies with the bullet. Its tip no longer hits twice as hard.
  - Try: Two cutlasses, or the Ballast Gun for a less traditional ballet
- Heartstrings pulls each ribbon home with a light attack of your weapon
- Pirouette attacks in every direction with your weapon while you spin
  - Try: A shotgun. It was not designed for this, and neither was the ballroom.
- Natural Nuisance is a heavy attack with your weapon, and the roots burst out from where it lands
- Guardian’s Fury with a ranged weapon can hit one enemy with several thorns of a fan. Each after the first deals 20%.
- Wardens now swing blades and thrust points, rather than thrusting everything
- Stampede follows your cursor while you run
- Skills open at levels 2, 3, 4, 6 and 8, instead of the last one at level 5

#### Items

- Added the Ballast Gun, a shotgun for two hands. It shoots 6 pellets, and both barrels at once with a heavy attack. It drops from level 8 on, and can be worn from level 6.
  - Try: `level 8`, then `give ballastGun`. Stand closer than feels wise.
- Added Padded and Cushioned, for resistance against physical and kinetic damage, which is what most monsters deal
- Added Stubborn, which gives Fortitude: your resistances hold more before they wear down. On one piece it is hardly worth a shrug, with resistance on all of them it is worth standing still for.
  - Try: Padded and Cushioned on everything you wear, two Stubborn ones, and a Brute
- Healthy is on belts and hats, too
- Added Evasion: two charges beside your health, each of which takes a fixed amount off a hit. A hit that you evade completely never happened, and leaves no status either.
  - Try: Stand in a Brute’s smash, then in a pack of rats, and see which of them the charges like
- The Courier’s and Stormchaser’s outfits have Evasion instead of Armor. Yours have changed as well.
- Added Slippery for stronger charges, Nimble for one more, Springy for having them back sooner, and Unbothered, which saves them for hits that are worth it
- Added two outfits for level 8 and up: Welder’s, with Barrier and Ferocity, and Beekeeper’s, with Armor and Tempo.
- Outfits can have an implicit: one piece does something of its own while you wear two others of the same outfit.
  - Try: Welder’s Gauntlets give 20 Attack Damage while you hold no weapon. Beekeeper’s Veil has bees, and they take your side.
- Each of the first six outfits has a hat. If you had finished one in the collection, you keep the rewards, but it wants its hat.
- Clothes give Might, Precision, Haste, Ferocity or Tempo, and never Attack Damage or Spell Power. Every class has a reason to look at every coat.
- Affixes get better tiers at almost every level, and the best are rare: 5% of rolls are T1, and 35% are T5.
- Affixes with a condition are worth it: about 10% to 20% more damage each, and 30% to 40% for hard ones, such as against Frozen enemies.
- Affixes that give Alignment also give 10% more buildup of the status that belongs to it. Hats can roll them now, with 40% instead of 30%.
- Items need a level, two below the one from which they drop. What you already wear stays on.
- The better weapons and clothes start at level 8 instead of 6, as levels come much faster now
- New characters find a matching outfit in their first rift, and a weapon that shows them something
  - Try: Start a new character, and see who you become
- Added Overgrown, an affix that turns what a weapon deals by itself into nature
- About twice as many threads and other mementos drop
- The Elevator Button keeps how well an affix had rolled: the best of one tier becomes the best of the next.
- The Courier’s Runners have a new picture

#### Levels

- Level 10 takes about 7 rifts, down from 14 and a half. Level 2 comes after about ten monsters.
- Every level gives more health, in step with how hard monsters hit: 100 at level 1 becomes 187 at level 10, before items. The banner and the character sheet say how much.
  - Try: Take everything off and stand in front of a Brute. You live. It is not dignified.
- You can open rifts up to 3 levels above the highest whose boss you have beaten
  - Try: Skip a rift or two as soon as you feel strong, and see who was right
- A rift above your level gives more experience, from 5% for one level to double for seven. One below it gives less by the same shares.
- Rifts open on Normal or Hard. At level 10, monsters on Hard have 3 times the health and deal 1.4 times the damage, and drop T1 affixes twice as often.
  - Try: `rift 5 --difficulty hard`
- On Normal, monsters have more health than before from level 2 on, up to 1.8 times as much at level 10. Your gear had been winning.

#### Monsters

- Attacks with a warning now hurt, and more the longer they warn: mostly a third to half of your health, and up to 70% from a boss. The first three rifts go easier on you.
  - Try: Stand in one on purpose. Once.
- Attacks without a warning hurt as little as before
- Monsters aim now. They turn after you while they wind up, and so do their warnings, until just before they land. One step to the side no longer beats everything, but walking on does.
  - Try: Take one step out of a Brute’s warning and wait. Then try the same with your feet moving.
- Quill Rats shoot five spines one after another and turn after you in between, for as much damage as before. The last ones are for those who stop too early.
- Brutes, Floor Models, Doorbusters and Vendlings deal kinetic damage. Whoever loses two thirds of their health to it in one go is dazed for a moment.
- Nobody is safe from monsters behind a pillar or a boat any more
- Added `gym`, a place with every pack of one tileset, each in a pen of its own. A pack rests until you hit it, comes back when the last of it is dead, and starts over when you walk away. Nobody earns anything, and dying only costs you your dignity.
  - Try: `gym wetfield`, then hit something you usually avoid. For a second opinion, `gym --level 10 --difficulty hard`.

#### World

- No passage in a rift is longer than 28 m
- Added birds, as a third body for every class. They have wings, a tail, and talons where others wear shoes.
  - Try: A bird in a straw hat with a Ballast Gun
- Feet stay where they are put. Whoever turns takes steps, instead of being turned like a figurine.
  - Try: Spin around as fast as you can, as anything

#### Interface

- Tooltips show with arrows which base stats are better or worse than what you wear, and weapons show their Damage per Second
- Hold Shift to compare, and every affix has a sign as well: a better or worse roll, something extra, something lost, or a swap.
  - Try: Compare a staff with two pistols
- Alt also shows what an affix could have rolled
- The riftstone offers your own level first, and says how much experience each level gives
- Your own health bar stays above you in rifts and in fights
- Fire and bullets light up the ground and leave marks on it. Smoke hangs where a bullet flew.
  - Try: A heavy attack with a pistol, somewhere dark
- When many things explode at once, the camera shakes less. Single ones shake it as before.
- After using a memento, you can still read what it changed
- Reporting a problem with F8 no longer holds up the game
- “Beast Back” is now called “Barding”
- Added this list
  - Try: Mark the lines that you have tried, and leave the others for tomorrow

#### Sound

- Only you hear the dice of your bets, and what others win is only heard close by

#### Fixes

- Fixed Alt getting stuck
- Fixed tapping Command stopping you in your tracks
- Fixed leaping into a portal and coming down somewhere else entirely
- Fixed things in rifts blocking more or less than where they stand
- Fixed pillars floating in the void. They were reflections without water.
- Fixed Hexdealers holding large weapons with a hand that was busy with cards. They now hold them in one, and look good doing it.
- Fixed human Wardens being followed around by a Hexdealer’s cards
- Fixed Wetfield’s boss sometimes running out of things to do
- Fixed walking closer than needed to people in town

### 2026-12-27

#### Fixes

- Fixed The Devil passing on Burning and Bleeding without their damage. Shared misery is whole again.
- Fixed skills chosen in the skill menu getting lost if you left while the game was still paused
- Fixed several casts at the same moment rolling the same
- Fixed hits that missed someone who had grown larger
- Fixed small stutters in fights, mostly in Firefox. The game also stopped holding on to everything it had ever drawn, so long sessions should run better.
- Fixed other websites being able to reach a game running on your computer

## MVP-3

### Skills

- Added the Dancer, whose ribbons go out with one skill and come home with another
- Every class now has 10 skills besides the dodge, to put in any slot you like. K opens the skill menu.
- Every class has two colours of its own, and every skill a shade of them
- Briar is a class now, called the Warden, and got Hoofboxing, Aerial Slam, Guardian’s Fury, Natural Nuisance and Nature Reserve
- Your weapon decides what many skills deal, and some of them are quite different with a ranged one
- Added Life, a damage type that heals your friends when you hit them
- Statuses build up first, and everyone’s hits fill the same bar

### Items

- Weapons for everyone: swords, rapiers, spears, handguns, staves, decks and needles, one in each hand if they fit.
- Added four outfits for higher levels, new affixes in tiers, and new uniques
- Added mementos, which change, add or raise the affixes on an item. Winding keys and threads are the common ones.
- Added the collection: hand items in at the tailor’s to fill it, outfit by outfit.

### Levels

- Players and rifts go up to level 10, and loot gets better on the way

### Monsters

- Enemies take turns to attack you. Those who wait circle and feint.
- Walls stop attacks, theirs and yours

### World

- Added Wetfield, a drowned shopping mall with its own monsters and its own boss. The sale is still on.
- Rifts are made of rooms drawn by hand
- People in town can be talked to. They run shops that are paid in scrap, a locker, a gambling table for items, and a card game at the bar.

### Interface

- Characters have a name, a body and a gender, and a screen to create them and choose between them
- Health and what your class spends are vessels at the bottom of the screen, and menus are brushed paint
- Bodies move by themselves: feet step, heads turn first, and the deer finally runs like one.
- Every damage type has a look of its own, on shots, on swings and on whoever is hit

### Sound

- The game has sound. It had been very quiet.

## MVP-2

### Skills

- Skills share conditions such as Pinned, Airborne and Withered, and make use of each other’s
- Stampede crashes into walls, and into whoever is between you and the wall
- Hold the mouse button on an enemy to lock on to it
- Static hits build up to Shocked, and then lightning strikes

### Items

- Monsters, chests and bosses drop loot: common, magic, rare and legendary, with affixes. Before, you took your clothes from a wardrobe.
- Every boss drops a legendary for everyone, and sometimes a unique, which nobody knows until someone picks it up
- Every item has a picture, and all clothes can be seen on whoever wears them
- Items on the ground glow by how rare they are

### Levels

- Added experience and levels 1 to 3. A level opens a skill.
- Rifts have levels too. Beating the boss of the highest opens the next.

### Monsters

- Added bloom rats, alone and in swarms. Quill Rats turn their back on you before they shoot, which isn’t rudeness.
- Every other monster got a body that fits the harbour, such as a dockworker, a pufferfish and a bell buoy
- Monsters come in groups of different sizes, and a whole swarm can be rare

### World

- Slackwater Row, a town of barges, took the place of the clearing in the forest. Nine people live there.
- Rifts lead into the drowned harbour

### Interface

- Characters and progress are saved
- Tooltips explain their own words, and the words in those explanations as well
- Hold Shift to see what you wear beside an item
- Added the terminal, on the key left of 1
  - Try: `conga`

## MVP-1

### Skills

- Added the Hexdealer, who draws tarot cards and throws them at people
- Added Briar, half dryad and half deer, who heals with sap and kicks with everything else
- Skills have cooldowns, tooltips and a place in the skill bar
- Space dodges. Attacks miss you for the first part of it.

### Items

- Added a bag with a grid, and items that take up room in it
- Added the first six outfits, from Bartender’s to Gala, and eight curios that react to what you do
- Added stats, armor, barrier, critical hits and damage types, each with an effect of its own, such as Burning, Chill and Poison

### Monsters

- Magic and rare monsters come with modifiers, and rare ones with a name
- Added Spitters, Brutes and Menders, and a boss at the end of every rift

### World

- Added rifts: a new dungeon each time, with torches that show the way. Yellow ones lead to the boss, and blue ones to side rooms.
- Go home at any time, and come back to the same spot in the rift
- Added a clearing in the forest to come home to, with a target dummy that tells your damage per second and never complains

### Interface

- Play together with friends, on one computer’s world
- A corner of the screen shows how your friends are doing, and which way they went
- F8 reports a problem, with a picture and the world as it was
