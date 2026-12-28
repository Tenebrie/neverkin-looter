# Changelog

What changed in Entailorment, for those who play it. The game shows the same list: type `changes` into its terminal.
What is a surprise isn't in here.

## Current

### 2026-12-28

#### Features

- **Melee attacks:** Their effects now fill all of the ground that they hit, from the weapon to the edge, and leave a trace of their type on it
  - Try: A fire weapon, then a cold one, and then `give theFence`
- **Weapon skills:** Skills that use the light and heavy attacks of your equipped weapon
  - Try: The same skill with a sword, a spear, a pistol and a staff
- **Aiming:** Monsters now turn towards their target while attacking, and so do their warnings
  - Try: Take one step out of a Brute’s warning and wait. Then keep walking.
- **Evasion:** Charges that take a fixed amount off a hit. A hit that is evaded completely has no effect at all.
  - Try: Stand in a Brute’s smash, then in a pack of rats
- **Barrier:** Now generated all the time, and fades by 20% of itself every second. It settles at the amount on your items.
  - Try: Fight a pack of rats in Lineworker’s, then stand in a Brute’s smash
- **Implicits:** Some items have an effect of their own while you wear 2 other pieces of their outfit
- **Rift difficulty:** Rifts can be opened on Normal or Hard. At level 10, monsters on Hard have 67% more health and deal 40% more damage. T1 affixes drop twice as often.
  - Try: `rift 5 --difficulty hard`
- **Birds:** A third body for every class
  - Try: A bird in a straw hat with a Ballast Gun
- **Gym:** `gym` in the terminal opens a place with every monster, for practice
  - Try: `gym wetfield`, or `gym --level 10 --difficulty hard`

#### Balance

- **Area of Effect:** Melee attacks now also get wider (previously only longer). Thrusts mostly get longer.
- **Mauls:** Light attacks now reach 3.3 m (previously 3.6)
- **Rapiers:** Light attacks now reach 3.5 m (previously 3.9) and are 33% wider
- **Spears:** Light attacks now reach 4.1 m (previously 4.4) and are 32% wider
- **Swords:** Light attacks now reach 3.1 m (previously 3.6)
- Maximum Health now increases with each level, from 100 at level 1 to 187 at level 10
  - Try: Take everything off and stand in front of a Brute
- While dual-wielding, heavy attacks now use both weapons
- Dual-wielding no longer grants 30% more attack speed
- Experience required to reach level 10 reduced by 52%
- Rifts above your level now grant more experience, from 5% for 1 level to 100% for 7 levels. Rifts below your level grant less by the same amounts.
- Rifts can now be opened up to 3 levels above the highest one you have completed
- Skills now unlock at levels 2, 3, 4, 6 and 8 (previously up to level 5)
- Monster health on Normal increased by up to 80% at level 10
- Monster attacks with a warning now deal 33–50% of your health, and up to 70% from bosses

#### New Items

- **Ballast Gun:** Two-handed shotgun (level 8)
  - Try: `level 8`, then `give ballastGun`
- **Beekeeper’s outfit:** Armor and Tempo (level 8)
- **Welder’s outfit:** Barrier and Ferocity (level 8)
- Hats for Bartender’s, Courier’s, Dredger’s, Gala, Gardener’s and Lineworker’s. Finished outfits in the collection keep their rewards, but miss their hat.

#### New Affixes

- **Cushioned:** +10–15% Kinetic Resistance (hat, chest, gloves, legs, back)
- **Nimble:** +1 Evasion Charge (boots, hooves)
- **Overgrown:** Turns the weak alignment of a weapon into nature (weapons)
- **Padded:** +10–15% Physical Resistance (hat, chest, gloves, legs, back)
- **Sealed:** Barrier settles 20–25% higher (belt, chest)
- **Slippery:** +2–4 Evasion (chest, legs, back)
- **Springy:** +20–30% Evasion Recovery (belt, boots, hooves)
- **Stubborn:** +40–60% Fortitude (chest, belt, legs, back)
- **Unbothered:** +3–5 Evasion Threshold (hat, gloves)

#### Items

- Courier’s and Stormchaser’s outfits now grant Evasion (previously Armor). This applies to existing items.
- Clothes now grant Might, Precision, Haste, Ferocity or Tempo, and no longer Attack Damage or Spell Power
- Items now require a level, 2 below the one they drop at. Items you wear stay on.
- Higher weapons and clothes now drop from level 8 (previously 6)
- Affixes now gain a better tier at almost every level. T1 drops in 5% of cases, T5 in 35%.
- Affixes with a condition now grant 10–20% more damage, or 30–40% if the condition is hard to meet
- Alignment affixes now also grant 10% more buildup of their status
- Alignment affixes can now drop on hats, with 40% (previously 30%)
- Barrier no longer waits 4 s after a hit to refill
- **Emitter Belt:** Now 7 Barrier (previously 25)
- **Gala outfit:** Now 13 Barrier (previously 30)
- **Lineworker’s outfit:** Now 14 Barrier (previously 32)
- **Humming:** Now +2–4 Barrier (previously +7–12). Existing items are converted.
- **Of the Lifeline:** The granted barrier now fades (previously lasted 6 s)
- Quickcharge is no longer available. Existing items now have Sealed.
- **Retorting:** Now deals 20–25% of the damage your barrier takes as force to whoever hit you (previously when it broke)
- **Sharing:** Now shares up to 6–10 of your barrier with a player who has none, every 5 s (previously when it broke)
- Healthy can now drop on hats and belts
- New characters now find a matching outfit in their first rift, and a weapon to go with it
  - Try: Start a new character
- Mementos now drop about twice as often
- **Elevator Button:** Now keeps how well the affix had rolled
- **Courier’s Runners:** New picture

#### Monsters

- Brute, Doorbuster, Floor Model and Vendling now deal kinetic damage (previously physical)
- Monsters now Daze you after dealing two thirds of your health as kinetic damage
- **Quill Rat:** Now fires 5 spines (previously 2) and turns towards you in between. Total damage is unchanged.
- **Stormbound:** Lightning no longer strikes the same place twice at once
- Pillars and boats no longer protect you from monsters

#### Warden

- Aerial Slam and Natural Nuisance are now weapon skills
- **Guardian’s Fury:** With a ranged weapon, several thorns can now hit the same enemy. Each after the first deals 20% damage.
- **Stampede:** Now follows the cursor while running
- Blades are now swung (previously thrust)

#### Dancer

- Heartstrings, Pirouette and Ribbon Lash are now weapon skills
  - Try: Pirouette with a shotgun
- **Ribbon Lash:** Heavy attacks now tie 2 ribbons
- **Ribbon Lash:** The tip no longer deals double damage

#### Hexdealer

- 52 Pickup, Fabulous Draw and Judgement are now weapon skills
- **Judgement:** Now also restores 75% of the cooldown if it hits no enemies

#### World

- Passages in rifts are now at most 28 m long
- Feet now stay on the ground while turning
  - Try: Spin around as fast as you can

#### Interface

- Tooltips now show Damage per Second for weapons, and arrows for better or worse base stats
- Holding Shift now also compares every affix with what you wear
  - Try: Compare a staff with two pistols
- Holding Alt now also shows what an affix can roll
- The riftstone now selects your own level first, and shows the experience of each level
- Your health bar now stays above you in rifts and in fights
- Fire and bullets now light up the ground and leave marks on it
  - Try: A heavy attack with a pistol, somewhere dark
- Camera shake reduced when many things explode at once
- Mementos now show what they changed after you use them
- Reporting a problem with F8 no longer pauses the game
- The game now resumes when you return to its tab, unless you had paused it yourself
- “Beast Back” renamed to “Barding”
- Added this list
  - Try: Mark the lines that you have tried

#### Sound

- Dice of other players can no longer be heard, and their winnings only up close

#### Fixes

- Fixed Alt getting stuck
- Fixed Command stopping your character
- Fixed leaping into a portal and landing in the wrong place
- Fixed things in rifts blocking more or less than their shape
- Fixed pillars floating in the void
- Fixed Hexdealers holding large weapons in the hand with the cards
- Fixed human Wardens being followed by a Hexdealer’s cards
- Fixed Wetfield’s boss sometimes stopping its attacks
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
