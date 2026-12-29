# Changelog

What changed in Entailorment, for those who play it. The game shows the same list: type `changes` into its terminal.
What is a surprise isn't in here.

## Current

### 2026-12-29

#### Features

- **Astral:** A new damage type, made of moonlight and stars. Tarot Decks and Silver Needles now deal it (previously Static and Physical), and so do Gilded Arcanas and Sailmaker’s Needles
  - Try: `class dancer`, then fight something in the `gym`
- **Starstruck:** The status that Astral hits leave on enemies. A hit on one Starstruck enemy, yours or a friend’s, also hits all others nearby for its full damage
  - Try: `gym`, then hit a whole pack with Astral until stars stand above them, and hit just one of them

#### Skills

- **Staves, tarot decks and needles:** Attacks now take a small step forward (previously back, as with guns)

#### New Affixes

- **Moonlit, Starlit, Dazzling and Spellbinding:** For Astral, as other types have theirs
- **Against Starstruck enemies:** Weapons, gloves and armor can now have stats that only count against them

#### Items

- **Outfits:** Their effects now each say how many pieces of the outfit you need, and how many you have on
- **Welder's Gauntlets:** Now give +12 Attack Damage while Unarmed (previously 20)
- **Welder's Boots:** Now also give +12 Attack Damage while Unarmed, with 3 pieces of the outfit
- **Welder's Hoof Caps:** Now also give +6 Attack Damage while Unarmed on each pair of hooves, with 3 pieces of the outfit
  - Try: Wear the whole outfit, leave your hands empty and hit something
- **Tidewarden's Lantern Belt:** Now doubles your light radius and leaves enemies within 5 m Blinded, with 4 pieces of the outfit
  - Try: `gym`, wear the coat, the cap, the gloves and the belt, and stand among them
- **Tidewarden's Lantern Belt:** Its light now also makes everything within reach warmer and brighter, so you see how far it blinds
- **Diver's Helmet:** Now puts you Underwater, with 4 pieces of the outfit. Enemies within 6 m run out of air in 4 s, and then lose 5 health every second
  - Try: `gym`, wear the helmet, the suit, the gauntlets and the belt, and stay in the middle of a pack
- **Stargazer's Orrery:** Now has five stars orbit around you, with 4 pieces of the outfit. Each explodes when it touches an enemy, for 14 Astral damage, and grows back
  - Try: `gym`, wear the orrery, the mantle, the gloves and the belt, and walk into a pack
- **Stargazer's Hoof Rings:** Now leave a trail of stars where your hooves come down, with 4 pieces of the outfit. Each pair of hooves that wears them leaves its own
  - Try: Wear them on both pairs, with the orrery and the mantle, and run through town
- **Outfits:** What their effects give in flat amounts now grows with the item level, such as Attack Damage while Unarmed
- **Suffocating:** Is a new condition, which takes a little health every second from whoever can't breathe
- **Blinded:** Is a new condition. Each hit has a 25% chance to miss, and half of that for heavy enemies

#### Warden

- **Natural Nuisance:** Now shows where it hits the ground
- **Sapflow:** Now strikes you and the ally closest to the cursor at once, hurt ones first, and never misses (previously thrown at the ground)
  - Try: `friend`, then use Sapflow while you aim anywhere
- **Sapflow:** Now restores 20% of maximum health at once and 10% over 6 s (previously 9% and 21%)
- **Sapflow:** No longer has a cooldown (previously 1 s)

#### Hexdealer

- **The Fool:** The copy now has your body
- **Leap:** Now scatters leaves in the colours of your class

#### World

- **Hits:** Feel heavier. You and whoever you hit are held for a moment, bodies fold around the blow, and only then does the push let go
  - Try: Kill something with a maul in the `gym`, and press F2 to compare it with how it was
- **Brute, Floor Model and Steamer Trunk:** Now turn with their weight. They start slowly, gather speed and can't stop at once, so you have a moment at their back
  - Try: `spawn brute`, then run around it
- **Brute and Floor Model:** Now step round one foot after the other as they turn, and a Brute spins on one foot when it swings all the way round
- **Brute and Floor Model:** Hardly turn any more once they raise themselves for a blow, so walking aside in time is enough
- **Brute:** Now waits for you if you run in circles around it, and swings all the way round if you stay at its back
- **Rifts:** Each rift is now in one of three moods, which change its colours. You see its name as you enter, such as Neon Wetfield.
  - Try: `rift --mood candy`, then `rift --mood stormy`
- **Colours:** The town has slightly warmer lamps and bluer shadows, and colours in the dark are calmer
- **Mist:** Drifts through the town and the harbour
- **Sirin:** So the bird people are called now. They have calmer necks, heads and feathers
- **Walking and running:** Feet now stay where you put them, also backwards, sideways and in turns. When you stop, your weight swings on for a moment, and you take a last small step. You stop as quickly as before
  - Try: Run, let go, and watch your skirt and your feet
- **Walking and running:** Feet no longer hang in the air or jump back when you turn around, dodge, or change speed in a run
  - Try: Run as a Sirin and tap the keys in all directions, with the cursor somewhere else
- **One weapon:** The hand behind your back now stays there while you walk, run and turn, and its elbow gives with your steps (previously the arm swung by itself in a run)
  - Try: Take only a rapier or a sword in hand, then run, stop and turn back
- **Dodge rolls:** You now tuck in your legs
- **Monsters:** Rats, Dockworkers, Ballast, spitters and all others with feet now walk on them instead of sliding over the floor
  - Try: `gym`, then have a pack of rats follow you
- **White flashes:** No longer appear for a moment on edges
- **Nature:** Melee attacks now also whip a thorny vine at enemies, which coils around whoever it hits and snaps. Heavy attacks twist three together
  - Try: Swing, thrust and dash at a pack of rats with a weapon that deals nature damage

#### Interface

- **Unfinished skills:** Now have a group of their own at the end of the list of skills. They still work as before
  - Try: Press K, and see which skills your class still lacks
- **Comparing items:** With Shift held, tooltips now list everything that would change if you wear the item, added up, with DPS first
  - Try: Hold Shift over a two-handed weapon while you hold two others
- **Comparing items:** Arrows and other signs no longer appear in tooltips
- **Tooltips of items:** Numbers and their icons now stand on one line, and sections are further apart
- **Talons:** Have a picture
- **Silver Needle:** Its tooltip now shows its Weak Physical Alignment
- **Looks:** `look` in the terminal draws the whole game in another style, such as `look deep`. `look off` ends it.
- **Talking to people and using the riftstone:** The menu now closes as soon as you walk, as the locker and shops do
- **Alignment:** Items list it above the status buildup that comes with it

#### Sound

- **Rapiers, spears and needles:** Thrusts and their hits have new sounds, and heavy attacks have their own
- **Cold and force:** Have new sounds, and heavy attacks have their own. Cold is one sheet of ice, and force a wave of air
- **Spirit and life:** Have new sounds, now also for hits and heavy attacks
- **Fire:** Flames lick up again after a hit, and heavy attacks have a hit of their own
- **Kinetic:** Has sounds for swings, spells and hits
- **Critical hits:** Have a new sound
- **Mauls, hooves and bare hands:** Have new sounds
- **Nature:** Attacks sound like one plant, from the swing to the hit
- **Fire:** Hits have a new sound
  - Try: a heavy attack with cold damage, beside a light one
- **House of Cards, Stack the Deck, The Devil and The Spread:** Now sound like cards

#### Fixes

- **Slow connections:** Skills and buffs that change how fast you move no longer pull your character back
- **Talking to people:** The menu no longer closes right away if you open it while you walk past. You walk back to them if you have to
- **Interacting:** Two quick presses of F now always count as two, such as to pick up two items or to open a rift
- **Explanations:** Escape now closes them for good, also while the cursor rests on what they explain
- **Airborne enemies:** No longer fly off when the game stalls
- **Shotguns:** Skills now say how many pellets they fire
- **52 Pickup, Hind Kick and Pas de Deux:** Now say what they really do

### 2026-12-28

#### Features

- **Melee attacks:** Their effects now fill all of the ground that they hit, from the weapon to the edge, and leave a trace of their type on it
  - Try: A fire weapon, then a cold one, and then `give theFence`
- **Hind Kick:** Its effect now rolls out from the hooves, the way that enemies fly, and leaves a trace of its type on all of the ground that it hits
  - Try: Kick a pack of rats with a fire weapon, then with a cold one
- **Rapiers:** Heavy attacks now dash 4 m through everyone in a line (previously a lunge on the spot). Aim close by to stay where you are.
  - Try: Dash through a pack of rats, turn around, and do it again
- **Rapiers:** With a second weapon, heavy attacks now dash whichever hand holds the rapier, and the other weapon strikes on the way. Area of Effect makes the dash longer.
  - Try: Guardian’s Fury with a rapier and a maul
- **Spears:** Heavy attacks are now a wide sweep that pushes enemies back by 2 m (previously a slam)
  - Try: Let a pack of rats surround you, then sweep them away
- **Swords:** Heavy attacks are now a slash in almost a half circle (previously a slam). Two swords slash in opposite directions and cross in front of you.
  - Try: Two swords of different damage types
- **Fire and static:** Together, now a white-hot bolt that sets the air on fire, burns on along its path and lands in a burst of flames
  - Try: `give lightningStaff` and `give kindlingPouch`, wear both, and use light and heavy attacks
- **Weapon skills:** Some skills now use the light and heavy attacks of your weapon, and differ with each
  - Try: The same skill with a sword, a spear, a handgun and a staff
- **Aiming:** Monsters now turn towards their target while attacking, and so do their warnings
  - Try: Take one step out of a Brute’s warning and wait. Then keep walking.
- **Evasion:** With any on your items, you have 2 charges, which each take that much off a hit. You regain one every 4 s. A hit that you evade completely has no effect at all.
  - Try: Stand in a Brute’s smash, then in a pack of rats
- **Barrier:** Now generated all the time, and fades by 20% of itself every second. It settles at the amount on your items.
  - Try: Fight a pack of rats in Lineworker’s, then stand in a Brute’s smash
- **Implicits:** Some items have an effect of their own while you wear 2 other pieces of their outfit
- **Rift difficulty:** Rifts can be opened on Normal or Hard. At level 10, monsters on Hard have 67% more health and deal 40% more damage. T1 affixes drop twice as often.
  - Try: `rift 5 --difficulty hard`
- **Birds:** A third body for every class
  - Try: A bird in a straw hat with a Ballast Gun
- **Birds:** New heads with rows of feathers, and a crest for each class, which rises in a fight and lies flat in a run
  - Try: Stand still for a while and watch her look around. Then put on a hat.
- **Birds:** Necks now bend, and heads stay still while the body moves below them
- **Birds:** No longer wear capes, hoods or high collars, which leaves room for wings. Wings now lift out of the way of elbows.
- **Free hand:** With one sword, rapier or handgun, the other hand now rests behind the back, and comes out for large attacks
  - Try: A Handgun in one hand and nothing in the other, on each body
- **Gym:** `gym` in the terminal opens a place with every monster, for practice
  - Try: `gym wetfield`, or `gym --level 10 --difficulty hard`
- **Hits:** Hits now show where the weapon meets the body, on small, large and airborne enemies. Weapons aim down at rats, and shots land on them.
  - Try: A rapier, a spear and a handgun against a pack of rats
- **Weight:** Hits of light and heavy attacks now push enemies away and make them flinch, less if they are heavy themselves. Bosses stay where they are. `hits` in the terminal opens sliders for it.
  - Try: `gym`, then open the sliders and switch between As before and New
- **Steps:** You now take a tiny step into each melee attack, where you walk, or towards the cursor if you stand still. Shots push you back a little if you stand still. `hits` in the terminal has sliders for both.
  - Try: Fight a pack with a sword, then set Steps in to 0 and do it again
- **Camera:** Now follows you softly, so that dashes and steps no longer jolt it
- **Setting back:** A hit that takes at least 3% of a monster’s health now delays the attack it is preparing, and its warning. Heavy monsters and rares resist, and bosses are immune.
  - Try: Hit a Brute with a heavy attack while it raises its fists
- **Reeling:** Enemies that lose at least 5% of their health to one hit now reel, and can neither walk nor attack for a moment. Losing a third breaks off their attack, even a charge, and smaller hits slow a charge down. Heavy monsters and rares resist, and bosses are immune.
  - Try: Hit a rat with a heavy attack while it charges at you
- **Blades:** A swing or thrust now hits enemies one after the other, as the blade gets to them, rather than all at once
  - Try: A heavy attack with a sword into a pack of rats
- **Warnings:** The sound of a warning now stops when its attack is broken off
- **Deaths:** Enemies are now thrown back by the hit that kills them, and fade faster
  - Try: A heavy attack into a pack of rats
- **Cursor:** Now turns red on enemies, and flashes white whenever you hit one, wherever it is
- **Shotguns:** Each pellet is now a small shot of its type with a trail of its own, and hits where it lands on the enemy
  - Try: A Ballast Gun, a light attack and then a heavy one
- **Shotguns:** Now fire with a blast of air, sparks and smoke, which is a lot larger from both barrels at once
- **Slams:** Now break the floor into cracks, tilted pieces and rubble, which close again after a while
  - Try: Let a Brute smash the ground in the gym, and look at what is left once the dust has settled
- **Slams:** The stronger the attack, the more of the floor breaks, from hairlines with a plain weapon to rubble
  - Try: The same slam at level 1 with nothing else on, and with everything that you have
- **Shots:** Heavy shots are now three strands that wind around each other
  - Try: Aerial Volley with a fire pistol
- **Shots:** Now fly straight from the weapon (previously curved towards the middle of whoever fired them)
- **Shotguns:** Pellets now fly almost straight in a messy bunch (previously in a wide cone), so more of them hit one enemy from further away, and fewer hit a crowd
- **Shots:** No longer break the floor below when they burst in the air
- **Hits on you:** The flash is now as strong as the share of your health that a hit takes (previously as strong for every hit)
- **Low health:** The edges of the screen now glow red while you are on low health. It never flashes, and “Low health glow” in the settings makes it stronger, weaker or turns it off.
  - Try: Let a Brute hit you a few times

#### Balance

- **Area of Effect:** Melee attacks now also get wider (previously only longer). Thrusts mostly get longer.
- **Mauls:** Light attacks now reach 3.3 m (previously 3.6)
- **Rapiers:** Attacks now hit in a straight line of the same width (previously a cone). Light attacks reach 3.5 m (previously 3.9).
- **Spears:** Light attacks now hit in a straight line of the same width (previously a cone), and reach 4.1 m (previously 4.4)
- **Swords:** Light attacks now reach 3.1 m (previously 3.6)
- Maximum Health now increases with each level, from 100 at level 1 to 187 at level 10
  - Try: Take everything off and stand in front of a Brute
- **Dual-wielding:** Heavy attacks now use both weapons at once
- **Dual-wielding:** No longer grants 30% more attack speed
- Experience required to reach level 10 reduced by 52%
- Rifts above your level now grant more experience: +5% for 1 level, up to +100% for 7 levels
- Rifts below your level now grant less experience: -5% for 1 level, down to none from 7 levels on
- Rifts can now be opened up to 3 levels above the highest one you have completed
- Skills now unlock at levels 2, 3, 4, 6 and 8 (previously up to level 5)
- Monster health on Normal now grows with the level of the rift, by up to 80% at level 10
- Most monster attacks with a warning now deal 33–50% of your health, up to 70% from bosses, and less in rifts below level 4
- **Attacking without walking:** Now counts as stationary again, although you take a tiny step with each attack
- **Aerial Volley:** With a shotgun, the damage to others next to the target now comes once for each blast (previously for each enemy hit)
- **Reeling:** Hard hits now also break off the volley of a Quill Rat
- **Shotguns:** Each blast now spreads its pellets in a new pattern

#### New Items

- **Ballast Gun:** Two-handed shotgun (item level 8)
  - Try: `level 8`, then `give ballastGun`
- **Beekeeper’s outfit:** Armor and Tempo (item level 8)
- **Welder’s outfit:** Barrier and Ferocity (item level 8)
- Hats for Bartender’s, Courier’s, Dredger’s, Gala, Gardener’s and Lineworker’s. Finished outfits in the collection keep their rewards, but miss their hat.

#### New Affixes

- **Cushioned:** +10–15% Kinetic Resistance (hat, chest, gloves, legs, barding)
- **Nimble:** +1 Evasion Charge (boots, hooves)
- **Overgrown:** Turns the weak alignment of a weapon into nature (weapons)
- **Padded:** +10–15% Physical Resistance (hat, chest, gloves, legs, barding)
- **Sealed:** +20–25% Barrier Retention: your barrier settles higher and fades more slowly (chest, belt)
- **Slippery:** +2–4 Evasion (chest, legs, barding)
- **Springy:** +20–30% Evasion Recovery (belt, boots, hooves)
- **Stubborn:** +40–60% Fortitude (chest, belt, legs, barding)
- **Unbothered:** +3–5 Evasion Threshold (hat, gloves)

#### Items

- Courier’s and Stormchaser’s outfits now grant Evasion (previously Armor). This applies to existing items.
- Clothes now grant Might, Precision, Haste, Ferocity or Tempo, and no longer Attack Damage or Spell Power
- Items that start to drop at level 8 now require level 6. Items you already wear stay on.
- The stronger versions of weapons and clothes now start at item level 8 (previously 6)
- Affixes now get a better tier at almost every item level. T1, the best of 5, drops in 5% of cases, and T5 in 35%.
- Affixes with a condition now add about 10–20% damage, or 30–40% if the condition is hard to meet
- Alignment affixes now also grant +10% buildup of their status
- Alignment affixes can now also drop on hats, with +40% alignment (+30% on weapons and gloves)
- **Barrier:** Now also generated right after a hit (previously after 4 s without one)
- **Copper Antenna:** Your lightning now leaves enough Heat to set enemies on fire with the third strike (previously almost none)
- **Dredger’s outfit:** Now 20 Armor and 25 Health without the hat (previously 16 and 15). This applies to existing items.
- **Diver’s outfit:** Now 32 Armor and 41 Health without the hat and belt (previously 26 and 24). This applies to existing items.
- **Kindling Pouch, Shelf Defense and Spore Crown:** Assists now count, so another player may finish the enemy
  - Try: Hurt a burning pack, and let another player do the rest
- **Static Sneakers:** Now leave as much Static Buildup as a static hit (previously almost none)
- **Emitter Belt:** Now 7 Barrier (previously 25)
- **Gala outfit:** Now 13 Barrier without the hat (previously 30)
- **Lineworker’s outfit:** Now 14 Barrier without the hat (previously 32)
- **Stargazer’s outfit:** Now 28 Barrier with all its pieces (previously 66)
- **Humming:** Now +2–4 Barrier (previously +7–12). Existing items are converted.
- **Of the Lifeline:** The granted barrier now fades (previously lasted 6 s)
- **Quickcharge:** No longer available. Existing items now have Sealed instead.
- **Retorting:** Now deals force damage to whoever hit you, for 20–25% of what your barrier took (previously around you when it broke)
- **Sharing:** Now shares up to 6–10 of your barrier with another player in your presence while they have none, every 5 s (previously when it broke)
- Healthy can now drop on hats and belts
- New characters now find a matching outfit in their first rift, and a weapon to go with it
  - Try: Start a new character
- Mementos now drop about twice as often
- **Elevator Button:** Now keeps how well the affix had rolled
- **Courier’s Runners:** New picture

#### Monsters

- Brute, Doorbuster, Floor Model and Vendling now deal kinetic damage (previously physical)
- Monsters now Daze you when their kinetic hits take two thirds of your health in quick succession
- **Quill Rat:** Now fires 5 spines (previously 2) and turns towards you in between. Total damage is unchanged.
- **Stormbound:** Two of its lightning strikes can no longer hit you at once
- Pillars and boats no longer protect you from monsters
- **Enemies:** Now have a red health bar, unless a modifier gives them its colour (previously in a colour of their own, which could look like that of a player)
- **Rats:** Are now lighter along the back, so they stand out from the floor

#### Warden

- **Aerial Slam:** Heavy attacks no longer leave enemies Airborne
- **Aerial Slam:** Swings and thrusts no longer push further than those of other skills
- Aerial Slam and Natural Nuisance are now weapon skills
- **Guardian’s Fury:** Now a weapon skill. Every attack is a Heavy Attack, and each in a row has another +20% Area of Effect, also with ranged weapons.
  - Try: Hold it with two swords, a rapier, and then a handgun
- **Guardian’s Fury:** Attacks take longer (previously 0.36 s, now 0.5 s), and cost 7 Tree Sap (previously 5)
- **Guardian’s Fury:** Has 70% less knockback, and no longer deals more damage at its far edge
- **Stampede:** Now follows the cursor while running
- Swords are now swung (previously thrust)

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
  - Try: Compare a staff with two handguns
- Holding Alt now also shows what an affix can roll
- The riftstone now selects your own level first, and shows the experience of each level
- Your health bar now stays above you in rifts and in fights
- Fire and bullets now light up the ground and leave marks on it
  - Try: A heavy attack with a handgun, somewhere dark
- Camera shake reduced when many things explode at once
- Mementos now show what they changed after you use them
- Reporting a problem with F8 no longer pauses the game
- The game now resumes when you return to its tab, unless you had paused it yourself
- The slot “Beast Back” is now called “Barding”
- Skills, items, affixes and explanations now use the same words everywhere, and several say more exactly what they do
- Buildups are now called Bleed, Burn, Chill, Daze and Poison Buildup (previously Bleeding, Burning, Chilled, Dazed and Poisoned)
- Slots are now called Hat, Belt, Gloves and Boots (previously Head, Waist, Hands and Feet)
- Added this list
  - Try: Mark the lines that you have tried

#### Sound

- **Cold and nature:** Attacks now sound like cold wind and crisp leaves (previously cracking ice and acid)
- **Footsteps:** The small step into each attack is now quiet (previously as loud as running)
- **Heavy attacks:** Now sound deeper and louder than light ones, and those of nature have sounds of their own
- **Weapons:** Swings, shots and hits are now quieter when their damage type has a sound of its own, and hits of damage types are louder
- **Fire and static:** Each moment now has one sound of its own: swings, shots, hits, a static strike, and catching fire
- **Damage types:** Fire, cold, static, nature, force, spirit and life now each have a sound of their own, for every weapon. Staves are heard only by it.
  - Try: A fire weapon, then a cold one, and then a staff
- **Nature Reserve:** Now sounds like bark that grows
- **Handguns and shotguns:** Shots are now 20% quieter
- Dice of other players can no longer be heard, and their winnings only up close

#### Fixes

- Shots now hit up to the end of their range, and no longer fly into enemies that they do not reach
- Shots no longer curve when you move while shooting
- Fixed the Alt key getting stuck
- Fixed the Command key stopping your character
- Fixed landing in the wrong place after leaping into a portal
- Fixed obstacles in rifts blocking more or less space than they take up
- Fixed pillars floating in the void
- Fixed Hexdealers holding large weapons in the hand with the cards
- Fixed human Wardens being followed by a Hexdealer’s cards
- Fixed Wetfield’s boss sometimes stopping its attacks
- Fixed your character walking closer than needed when you talk to people in town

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
