# Affixes: a first catalogue

A proposal by the lead developer (2026-12-21), which the user asked for without constraints beyond
`itemDesign.md` and `stats.md`: "toss ideas that are going to get pruned later". So this has more
than the game needs, on purpose. What survives play gets numbers that a script checks; the rest goes.

Numbers are for levels 1–10, next to a level-1 character as of that day: Briar had attack damage 8,
spell power 6 and 140 health, and a whole outfit gives about 3 attack damage, 6 spell power and 4 armor. They are
for a magic item; a rare's affixes roll the same ranges, it only has more of them.

## The grammar

- **A prefix is simple:** a stat, or what your hits carry. "+5 Might", "Galvanised". **A suffix is complex:** a
  condition, a small behaviour, or something funky. "of the Night Shift", "of Last Orders". That is a rule of
  thumb of the user's (2026-12-25), not a hard one. Ward and Reprisal have conditions and are still prefixes.
- So a rare reads like a sentence: _Galvanised Sparking Dredger's Gauntlets of the Sidestep and of
  Small Hours_: static that shocks sooner, and it rewards dodging and fighting at night-shift tempo. A player
  reads what it does from the name before the tooltip.
- **Names come from the world,** not from Latin or gems: trades, weather, the harbour, the bar. That
  makes the loot part of the setting, which is messy, salvaged and hopeful.
- **One of each family per item,** as agreed. A family is a set of choices of equal worth. Its
  members are told apart by their word, so two items' "Quick" always mean the same trade.

## Prefixes: what your hits carry

Plain stats are families of their own since 2026-12-25, see below. The first catalogue had them, and between
2026-12-22 and then only bases gave them.

| Family      | Members (one per item)                                                                                                                                                                                                                              | Slots                                                      |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Alignment   | **Galvanised** (static), **Searing** (fire), **Rimed** (cold), **Venomous** (nature), **Leaden** (kinetic), **Barbed** (physical), **Moonlit** (astral): 30% alignment with that type, or 40% on a hat, and 10% more buildup of its status          | weapon, off hand, gloves, hat                              |
| Buildup     | **Sparking** (static), **Smouldering** (burning), **Frosted** (chill), **Festering** (poison), **Lacerating** (bleeding), **Jarring** (daze), **Dazzling** (starstruck): +20–30% buildup of that status, up to 61–75% from item level 41            | weapon of that type, gloves, hat, belt                     |
| Opportunist | Against an enemy with a status: **Keen-eyed** +8 precision · **Cruel** +25 ferocity · **Exploiting** 10% more damage against one with two or more. All three are shelved                                                                            | weapon, gloves, hat                                        |
| Ward        | **Sharing**: share up to 6–10 of your barrier with another player in your presence while they have none, once every 5 s · **Retorting**: 20–25% of the damage that your barrier takes goes back as force to whoever hit you, up to 30% from level 6 | supporting ones: weapon, off hand, chest, legs, back, belt |
| Reprisal    | When you are hit in melee: **Bracing** your next hit deals +10 physical damage, whenever that is · **Steadfast** +6 armor for 3 s, up to 3 times                                                                                                    | chest, legs, back, belt, feet, hooves                      |
| Weather     | **Insulated** (static), **Fireproof** (fire), **Lined** (cold), **Scrubbed** (nature): +15–25 resistance of one type · **Anatine**: +4–6 of all four, on chest and legs only                                                                        | hat, chest, legs, back, feet, hooves                       |

Alignment is the flagship: it doesn't add damage, it moves damage. A spear with a Galvanised glove is
part static, so it starts building shock, and its effects draw blue. Three Galvanised items make
90% of it static, without a new skill. Buildup and Opportunist then turn what alignment
reaches into a build.

A try (2026-12-24): on a weapon, Buildup asks for the type that the weapon deals on its own. Nothing deals
nature on its own yet, so Festering doesn't roll on weapons.

### Altered: what an item can become

From the user's draft (2026-12-24). They give their item a tag or another weak type, which opens it to
the affixes that ask for it. What takes both hands has stronger versions of the first two, which are affixes of
their own with the same name.

| Member                                                                                           | What it does, from level 1, and from 6                                             | Slots                                |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------ |
| **Supporting**                                                                                   | Supporting, and 5–10, 8–15 Healing Power. Twice that for both hands                | weapon, off hand, gloves, hat, chest |
| **Worried**                                                                                      | Supporting, and 2–4%, 4–6% move speed in a group. Twice that for both hands        | gloves, weapons for spells           |
| **Kindled**, **Rimebound**, **Electrified**, **Weighted**, **Overgrown**, **Starlit**, **Honed** | The weak alignment becomes fire, cold, static, kinetic, nature, astral or physical | weapons of any other type            |
| **Healing**                                                                                      | The weak alignment becomes Life, which heals allies and does nothing to enemies    | weapons                              |

Life heals 10% of the damage it would have been, and leaves Regeneration. Both are guesses for now, in
`damageTypes.ts` and `ailments.ts`. No other affix gives Life, and nothing asks for Life items yet.

### Lightning: where it hits harder

The user's idea, 2026-12-26. A suffix on static weapons, gloves and hats. It counts by the part of the buildup that its wearer filled, whoever completes it.

- **of the Lightning Rod:** 15–20%, from level 6 up to 30%, more damage to its main target.
- **of the Extension Cord:** 30–40%, from level 6 up to 60%, more damage to others nearby, who share a third of it. Does nothing against a lone enemy.

### Swashbuckler: the guaranteed family on single-wielding weapons

From the user's draft (2026-12-24). The first prefix of such a weapon is always one of these. They give
**Affix Power** while the other hand is empty, which is called Swashbuckling: a share more of what other
affixes rolled. None of them raises another. A second weapon brings affixes of its own, so these make
one item's count for more.

| Member        | This item, from level 1, and from 6 | Another item                       |
| ------------- | ----------------------------------- | ---------------------------------- |
| **Daring**    | 50–80%, 70–110%                     | none                               |
| **Puffing**   | half as much as the other           | the chest armor: 80–110%, 100–140% |
| **Strutting** | half as much as the other           | the boots or hooves: as Puffing    |
| **Preening**  | half as much as the other           | the helmet: as Puffing             |

**Of Rapid Slashes**, a suffix on the same weapons, gives 1–2% attack speed for each hit of the last 4 s,
2–3% from level 6 and 3–5% from level 11, without a limit. It is shelved since 2026-12-24: the user reached
+3250% with it, loved it, and made it the effect of a unique instead, Overlock, see `itemDesign.md`. Swords that
have it go on as they were. What bounds it is that nobody uses a skill more than once a tick, 60 times a
second.

### Plain stats

Split by the user and the lead developer (2026-12-25), so that a family is a choice and several make a build.
Values are at level 1. Amounts grow with the item's level, and shares and those about a resource don't.

| Family        | Members (one per item)                                                                                                                     | Slots                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| **Might**     | **Mighty** +3–5 Might, or what its tags allow, see below                                                                                   | weapon, hat                                                 |
| **Critical**  | **Precise** +3–5 Precision · **Ferocious** +3–5 Ferocity                                                                                   | weapon, gloves                                              |
| **Pace**      | **Hasty** +3–5 Haste · **Rhythmic** +3–5 Tempo                                                                                             | gloves, hat, belt                                           |
| **Vigor**     | **Healthy** +7–12 Health                                                                                                                   | chest, legs, back, belt, hat                                |
| **Padding**   | **Padded** +10–15% Physical Resistance · **Cushioned** +10–15% Kinetic Resistance, up to 20% from level 6                                  | chest, legs, back, gloves, hat                              |
| **Fortitude** | **Stubborn** +40–60% Fortitude, up to 90% from level 6                                                                                     | chest, belt, legs, back                                     |
| **Recovery**  | **Rested** +0.5–1 Natural Health Recovery · **Airing** +20–30% Natural Resistance Recovery                                                 | belt                                                        |
| **Guard**     | **Sturdy** +3–5 Armor · **Slippery** +2–4 Evasion · **Humming** +2–4 Barrier · **Spiked** +3–5 Thorns                                      | chest, legs, back                                           |
| **Evasion**   | **Nimble** +1 Evasion Charge · **Springy** +20–30% Evasion Recovery, up to 45% from level 6 · **Unbothered**: hits below 3–5 use no charge | boots and hooves; Springy also belt; Unbothered hat, gloves |
| **Barrier**   | **Sealed**: the barrier fades more slowly and settles 20–25% higher, up to 35% from level 6                                                | chest, belt                                                 |
| **Vampirism** | **Vampiric** +3% Vampirism, which restores at most 10% of maximum health a second                                                          | weapon, gloves, hat                                         |
| **Resource**  | Wardens: **Resinous** +10–20 Max Tree Sap · **Sprouting** +0.2–0.5 Tree Sap Recovery                                                       | belt                                                        |

**Might** has more members on items with a tag: **Soothing** (supporting) +3–5 Healing Power, and on a weapon that
deals the type on its own **Serrated** (physical) Bleed, **Blazing** (fire) Burn, **Virulent** (nature) Poison and
**Thunderous** (static) Shock Intensity by 15–20%, **Glacial** (cold) Freeze, **Dizzying** (kinetic) Daze
and **Spellbinding** (astral) Starstruck Duration by 20–30%. Of a status that several filled, each strengthens their own part.

Padding has less than Weather, as nearly every monster deals one of its two types, and armor works against both. Fortitude is worth more the more
resistance its wearer has, see `stats.md`.

Every class gets its own members of Resource. They were on a beast's back at first, but every body can be a
Warden. An affix that is `onlyFor` a class rolls on what drops for a player of that class, what they gamble for and
what they craft, never on a shop's shelf, and does nothing for others.

### On feet and hooves

The first prefix is always one of Movement, and Briar chooses twice: **Quick** +10% move speed, or +5% and 5 of a
stat while moving, which is haste for **Purposeful** and tempo for **Restless**. **Light**, +10–15% Dodge Recovery,
and **Quiet**, +20–30% Stealth, are families of their own. **Sure**, against pushes and staggers, waits.

**of Footwork** (suffix): reduces the move speed penalty of skills by 5–15%, so that 10% make 50% into 55%.

### Stats with a condition

Each stat is a family, so a winding key keeps the stat and changes the condition (the user, 2026-12-27). Every slot has conditions of
one theme, so that its suffixes stay few and one can guess where to look. All are in `statWithCondition.ts`.

| Slot         | Conditions, in the order of the key                  | Stats                   |
| ------------ | ---------------------------------------------------- | ----------------------- |
| Legs         | 2 s after a dodge, moving, stationary                | Might, Ferocity, Armor  |
| Feet, hooves | 2 s after a dodge, moving, stationary                | Haste, Precision, Armor |
| Chest        | low health, full health                              | Might, Haste, Armor     |
| Back         | bag at least half-full, bag less than a quarter full | Might, Haste, Armor     |
| Belt         | moving, stationary, low health                       | Natural Health Recovery |

Weapons and gloves go by the enemy, see `againstStatus.ts`, and hats have none. Belts are for what comes back: health, resistances,
a class's resource, and of the Harvest (the user, 2026-12-27, after the flasks of other games).

A rare, short or dangerous condition gives about half as much again: 4–6 Might while moving, 6–9 after a dodge.

## Suffixes: habits

Each rewards something a player does, so it gives a build a shape and a reason to play a certain way.
They use the item reactions that the curios use, so most need nothing new in the engine.

### Rhythm: what you do

| Suffix                | Habit                                                                        |
| --------------------- | ---------------------------------------------------------------------------- |
| **of the Opening**    | 40% more damage on Opening Strike, the first hit on an enemy.                |
| **of Follow-through** | Every third hit on the same enemy deals 20% more.                            |
| **of the Long Reach** | +15% damage against enemies farther than 6 m.                                |
| **of Close Quarters** | +15% damage against enemies within 2 m.                                      |
| **of Small Hours**    | Cooldowns recover 30% faster while no skill is ready.                        |
| **of the Encore**     | Using a skill on cooldown makes the next attack within 2 s free of recovery. |

The pairs are meant: Long Reach and Close Quarters are the same worth for opposite players.

### State: how you are

| Suffix                  | Habit                                                                  |
| ----------------------- | ---------------------------------------------------------------------- |
| **of Composure**        | Above 90% health: +12% damage.                                         |
| **of the Full Battery** | While your barrier is settled: +10% spell damage.                      |
| **of the Thaw**         | While a resistance is worn below 50%: Natural Health Recovery doubled. |

### Reward: what follows a kill

| Suffix               | Habit                                                |
| -------------------- | ---------------------------------------------------- |
| **of the Harvest**   | +3–5 health for a killing blow, where assists count. |
| **of Momentum**      | Each kill: +4% haste for 3 s, stacking to 5.         |
| **of the Scavenger** | Kills refill 1 s of the dodge's recharge.            |

### Statuses with two halves

The shock design is the model: the attack half fills, the spell half strikes. Suffixes push one half,
so the same status means different things for different builds.

| Suffix                 | Half   | Habit                                                           |
| ---------------------- | ------ | --------------------------------------------------------------- |
| **of the Storm Front** | attack | Static buildup +30%.                                            |
| **of the Thunderhead** | spell  | Lightning strikes reach 30% farther and deal 15% more.          |
| **of the Open Wound**  | attack | Bleed Buildup +30%.                                             |
| **of Haemorrhage**     | spell  | Bleeding lasts 40% longer.                                      |
| **of Kindling**        | attack | Burn Buildup +30%.                                              |
| **of the Wildfire**    | spell  | Burning spreads to one enemy nearby when its target dies.       |
| **of the Deep Freeze** | spell  | Frozen enemies take 20% more from the hit that ends the freeze. |

The others follow the statuses as they are built, so none of these is built before its status.

### Co-op: for your partner

Co-op affixes protect, heal, control and move, and never multiply damage, as agreed. They are what
makes two players' gear talk to each other.

| Suffix                  | Habit                                                                                                                                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **of the Lifeline**     | 20 barrier, which fades, for another player in your presence who reaches low health. Once every 2 s, and whoever falls low in between gets it then, if they still are. |
| **of Last Orders**      | Allies in your presence, you too, restore 3 health on killing blows of their own. Supporting gloves only.                                                              |
| **of the Buddy System** | Dodging within 4 m of a friend gives you both 20% move speed for 2 s.                                                                                                  |
| **of the Relay**        | Your static buildup on an enemy also counts when your friend completes the fill.                                                                                       |
| **of the Tow Line**     | Your pushes pull enemies towards your nearest friend instead of away from you.                                                                                         |
| **of the Lookout**      | Enemies you hit are marked for 4 s: your friends' first hit on them can't miss its buildup.                                                                            |

The Relay and Lookout are for shock as the user designed it: one player primes, the other strikes.

## Patina: gear that becomes yours

**An affix that grows with use,** for "an item can feel made, not only found" and a setting where
everything is worn and mended. A patina suffix starts small, and grows with what the item does, up to
a cap set by the item level. The tooltip shows how far along it is, like a progress bar.

| Suffix        | Grows with               | At full                                            |
| ------------- | ------------------------ | -------------------------------------------------- |
| **Broken-in** | distance walked in it    | +8% move speed (boots and hooves)                  |
| **Blooded**   | kills with it            | +3 Might (weapons)                                 |
| **Weathered** | damage of one type taken | +20 resistance to that type (the type it met most) |
| **Familiar**  | time worn                | +5% to its other affixes' values                   |

Patina stays with the item when it is traded, so a friend's hand-me-down boots come broken in. It
is a reason to keep a good item rather than replace it with one 3% better, which crafting wants too.

## Implicits: what a base is

Implicits come with a base and make it a sidegrade rather than a number. Ideas for the first outfits:

| Base                  | Implicit                                                    |
| --------------------- | ----------------------------------------------------------- |
| Bartender's Waistcoat | (exists)                                                    |
| Courier's Runners     | The first 2 s after leaving a rift's start: +30% move speed |
| Dredger's Waders      | Slowing ground (water, chill) slows you 50% less            |
| Lineworker's Gloves   | +20 static resistance; static buildup on you is 25% slower  |
| Gardener's Smock      | Healing you receive is 10% stronger (Mending)               |
| Gala Gown             | Enemies that hit you are taunted towards you for 1 s        |
| Any back piece        | +2 bag cells (saddlebags carry)                             |

The back piece's extra bag room is a body budget answer: Briar's back stands in for legs and carries.

## Rare names

A rare gets a name of two words from lists by slot, as Diablo's did, but from the world: _Brine
Mender_, _Small-Hours Waltz_, _Gutter Comet_, _Copper Lullaby_, _Tidewrack Stride_. Word lists per slot
in the item's own folder, so each slot sounds like itself: boots move (Stride, March, Drift), gloves
grip (Grasp, Knuckle, Clutch), chests hold (Keep, Hearth, Shell).

## Wild ones, for pruning

Kept here because the user asked for fun, not because they are ready:

- **Heirloom:** an affix that's locked until the item is worn by a second player, then unlocks for
  both. Gifts between partners.
- **Twinned:** on Briar's hoof pieces, an affix that is stronger when front and hind pieces are from
  the same outfit. Sets in miniature, only for four legs.
- **Tidal:** an affix whose value swings slowly between half and double over a minute; the tooltip
  shows the tide. Worth averages out; it rewards timing a boss phase.
- **Superstitious:** +12% damage, but only on odd-numbered rift floors. (The bartender swears by it.)
- **Second-hand:** a magic item that rolls one suffix from a pool of items the party has sold. Loot
  with a past.
- **Overclocked:** +20% haste, and each skill used costs 1 health. A pact, opt-in, never a tax.

## What it needs in the engine

- **More** (a multiplier stat), already noted in `itemDesign.md`: Fervour's "Focused" and many
  suffixes say "deals X% more".
- **Conditional stats:** a stat line that applies while a condition holds (standing still, full
  barrier, below half health). One mechanism for most of State and Rhythm.
- **Counters on items** for patina, saved with the item.
- **Alignment** with damage types, from `stats.md`.
- Everything else is an item reaction, like the curios.

## The first set to build

For MVP-2's drops, the smallest set that already plays differently:

- Prefixes: Alignment, Buildup, Opportunist, Ward, Reprisal, Weather, and Movement on feet and
  hooves (reshaped on 2026-12-22; the first build had plain-stat prefixes).
- Suffixes: of the Sidestep, of Planting, of the Opening, of Nerve, of the Harvest, of
  Last Orders, of the Lifeline. Rhythm, state, recovery and co-op, two each.
- One patina: Broken-in, on boots and hooves, to see if growing gear feels as good as it sounds.

Shock's halves and the rest come with the systems they need.

Built (2026-12-22), with the numbers above at level 1, where flat ones also have weaker tiers, see `itemDesign.md`: the six of Alignment, Buildup
and Weather each, Keen-eyed, Cruel and Exploiting, Sharing and Retorting, Spiked,
Bracing and Steadfast, Quick, Purposeful, Light and Quiet, and the eight suffixes. Alignment's 30%
makes that much of the damage its type, see `stats.md`. Buildup multiplies what each type's effect builds up: wounds (also those that kinetic
hits tear open, by kinetic's), the daze's stagger, heat, chill, static (before Shock's rate) and
toxin. A status, for Opportunist, is a type's ailment, or the freeze and Shock that cold and static
lead to, each type once; Opportunist goes by the target as each hit lands, and the critical roll
comes after it. Reprisal answers a
monster within 3 m, as what a hit came from isn't known; Bracing's hit is the next of a skill that
lands, however long that takes, and Steadfast gives its armor for 3 s after the last hit. Ward rolls
on the weapon slot too, which is also the off hand, and Weather on the slots above, so that every
slot reached three prefix and three suffix families then: of Nerve also rolls on legs. Left out, for now:
Wide and Lingering (area and duration), Sure (poise), and the Patina. Broken-in waits for the user's
thoughts on patina. Of the Opening follows the first hit on each enemy with 40% of what it dealt
again, as an extra hit that the enemy's defences don't take from a second time. Of the Sidestep
gives its 25% to every hit that skills used after the dodge land within 1.5 s of it, and nothing
else. Of the Lifeline throws its barrier once for each time that a friend falls to low health.

Shelved: the whole Opportunist family, and of the Free Hand.
