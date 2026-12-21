# Affixes: a first catalogue

A proposal by the lead developer (2026-12-21), which the user asked for without constraints beyond
`itemDesign.md` and `statDraft.md`: "toss ideas that are going to get pruned later". So this has more
than the game needs, on purpose. What survives play gets numbers that a script checks; the rest goes.

Numbers are for levels 1–10, next to a level-1 character: Briar has attack damage 8, spell power 6
and 140 health, and a whole outfit gives about 3 attack damage, 6 spell power and 4 armor. They are
for a magic item; a rare's affixes roll the same ranges, it only has more of them.

## The grammar

- **A prefix is power: a stat.** It says how much. "Riveted", "Galvanised", "Quick".
- **A suffix is a habit: a condition or a small behaviour.** It says when, or what happens. "of the
  Night Shift", "of Last Orders". Suffixes are where a build gets its rhythm, and they are what makes
  two yellow items with the same stats play differently.
- So a rare reads like a sentence: _Galvanised Riveted Dredger's Gauntlets of the Sidestep and of
  Small Hours_: static and armor, and it rewards dodging and fighting at night-shift tempo. A player
  reads what it does from the name before the tooltip.
- **Names come from the world,** not from Latin or gems: trades, weather, the harbour, the bar. That
  makes the loot part of the setting, which is messy, salvaged and hopeful.
- **One of each family per item,** as agreed. A family is a set of choices of equal worth. Its
  members are told apart by their word, so two items' "Quick" always mean the same trade.

## Prefixes: power

### Damage

| Family    | Members (one per item)                                                                                                                                               | Slots                    |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Edge      | **Honed**: +2–3 attack damage · **Weighted**: +2 attack damage, +4% stagger · **Serrated**: +1–2 attack damage, +bleeding build-up                                   | weapon, gloves           |
| Charge    | **Charged**: +3–5 spell power · **Lingering**: +2–4 spell power, effects of spells last 15% longer · **Wide**: +2–4 spell power, +10% area                           | weapon, off hand, hat    |
| Fervour   | **Fervent**: +8–12% increased damage · **Focused**: +14–18% increased damage with one tag (attacks, spells, a type)                                                  | any, rarely              |
| Precision | **Keen**: +3–5% precision · **Cruel**: +15–25% ferocity · **Measured**: +2% precision, +10% ferocity                                                                 | weapon, gloves, hat      |
| Alignment | **Galvanised** (static), **Searing** (fire), **Rimed** (cold), **Venomous** (nature), **Leaden** (kinetic): the item adds 25–50% weight of its type to what you deal | weapon, off hand, gloves |

Alignment is the interesting one: it doesn't add damage, it moves damage. A spear with a Galvanised
glove is part static, so it starts building shock, and its effects draw blue. Three Galvanised items
make a physical class a static one, without a new skill.

### Speed

| Family | Members                                                                                           | Slots               |
| ------ | ------------------------------------------------------------------------------------------------- | ------------------- |
| Haste  | **Brisk**: +5–8% haste · **Restless**: +3–5% haste, and 2% more each second in combat, up to +10% | gloves, weapon      |
| Tempo  | **Patient**: +12–18% tempo · **Rhythmic**: +8% tempo, and each hit takes 0.05 s off a cooldown    | off hand, hat, belt |

### Defence

| Family  | Members                                                                                                              | Slots                     |
| ------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Plate   | **Riveted**: +4–6 armor · **Padded**: +3 armor, +10 health · **Oilskin**: +3 armor, +10 to one resistance            | chest, legs, back, gloves |
| Vigour  | **Hale**: +12–18 health · **Stubborn**: +8 health, +0.3 regeneration                                                 | chest, legs, back, belt   |
| Ward    | **Shielded**: +15–20 barrier · **Quickcharge**: +10 barrier, refills 1 s sooner                                      | belt, chest, off hand     |
| Weather | **Insulated** (static), **Fireproof** (fire), **Lined** (cold), **Scrubbed** (nature): +15–25 resistance of one type | hat, chest, hooves        |

### Movement: the guaranteed family on feet and hooves

As agreed: a shoe's or hoof piece's first prefix is always one of these, and the player chooses what to
give up. Briar chooses twice.

| Member         | What                                                               |
| -------------- | ------------------------------------------------------------------ |
| **Quick**      | +25% movement speed                                                |
| **Purposeful** | +20% movement speed, and 6% more damage for 2 s after moving 1 s   |
| **Sure**       | +20% movement speed, and pushes and staggers hold you for 30% less |
| **Light**      | +20% movement speed, and the dodge recharges 15% faster            |
| **Quiet**      | +20% movement speed, and monsters notice you from 25% closer       |

## Suffixes: habits

Each rewards something a player does, so it gives a build a shape and a reason to play a certain way.
They use the item reactions that the curios use, so most need nothing new in the engine.

### Rhythm: what you do

| Suffix                | Habit                                                                        |
| --------------------- | ---------------------------------------------------------------------------- |
| **of the Sidestep**   | After a dodge, the next hit within 1.5 s deals 25% more.                     |
| **of Planting**       | While you haven't moved for 1 s: +8 armor and +10% precision.                |
| **of the Opening**    | The first hit on each enemy deals 40% more.                                  |
| **of Follow-through** | Every third hit on the same enemy deals 20% more.                            |
| **of the Long Reach** | +15% damage against enemies farther than 6 m.                                |
| **of Close Quarters** | +15% damage against enemies within 2 m.                                      |
| **of Small Hours**    | Cooldowns recover 30% faster while no skill is ready.                        |
| **of the Encore**     | Using a skill on cooldown makes the next attack within 2 s free of recovery. |

The pairs are meant: Long Reach and Close Quarters are the same worth for opposite players, as are
Planting and Sidestep.

### State: how you are

| Suffix                  | Habit                                                       |
| ----------------------- | ----------------------------------------------------------- |
| **of Nerve**            | Below half health: +15% damage and +10% haste.              |
| **of Composure**        | Above 90% health: +12% damage.                              |
| **of the Full Battery** | While your barrier is full: +10% spell damage.              |
| **of Scar Tissue**      | When your barrier breaks, gain 8 armor for 4 s.             |
| **of the Thaw**         | While a resistance is worn below 50%: regeneration doubled. |

### Reward: what follows a kill

| Suffix               | Habit                                                              |
| -------------------- | ------------------------------------------------------------------ |
| **of the Harvest**   | +3–5 health per kill (Harvest).                                    |
| **of the Leech**     | 3% of damage dealt comes back as health, up to 4 a second (Leech). |
| **of Momentum**      | Each kill: +4% haste for 3 s, stacking to 5.                       |
| **of the Scavenger** | Kills refill 1 s of the dodge's recharge.                          |

### Statuses with two halves

The shock design is the model: the attack half fills, the spell half strikes. Suffixes push one half,
so the same status means different things for different builds.

| Suffix                 | Half   | Habit                                                           |
| ---------------------- | ------ | --------------------------------------------------------------- |
| **of the Storm Front** | attack | Static build-up +30%.                                           |
| **of the Thunderhead** | spell  | Lightning strikes reach 30% farther and deal 15% more.          |
| **of the Open Wound**  | attack | Bleeding build-up +30%.                                         |
| **of Haemorrhage**     | spell  | Bleeding lasts 40% longer.                                      |
| **of Kindling**        | attack | Burning build-up +30%.                                          |
| **of the Wildfire**    | spell  | Burning spreads to one enemy nearby when its target dies.       |
| **of the Deep Freeze** | spell  | Frozen enemies take 20% more from the hit that ends the freeze. |

The others follow the statuses as they are built, so none of these is built before its status.

### Co-op: for your partner

Co-op affixes protect, heal, control and move, and never multiply damage, as agreed. They are what
makes two players' gear talk to each other.

| Suffix                  | Habit                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------- |
| **of the Lifeline**     | When a friend within 8 m falls below 30% health, you both gain 20 barrier. Once per 15 s.    |
| **of Last Orders**      | Your kills heal friends within 8 m for 3 (a round on the house).                             |
| **of the Buddy System** | Dodging within 4 m of a friend gives you both 20% movement speed for 2 s.                    |
| **of the Relay**        | Your static build-up on an enemy also counts when your friend completes the fill.            |
| **of the Tow Line**     | Your pushes pull enemies towards your nearest friend instead of away from you.               |
| **of the Lookout**      | Enemies you hit are marked for 4 s: your friends' first hit on them can't miss its build-up. |

The Relay and Lookout are for shock as the user designed it: one player primes, the other strikes.

## Patina: gear that becomes yours

**An affix that grows with use,** for "an item can feel made, not only found" and a setting where
everything is worn and mended. A patina suffix starts small, and grows with what the item does, up to
a cap set by the item level. The tooltip shows how far along it is, like a progress bar.

| Suffix        | Grows with               | At full                                            |
| ------------- | ------------------------ | -------------------------------------------------- |
| **Broken-in** | distance walked in it    | +8% movement speed (boots and hooves)              |
| **Blooded**   | kills with it            | +3 attack damage (weapons)                         |
| **Weathered** | damage of one type taken | +20 resistance to that type (the type it met most) |
| **Familiar**  | time worn                | +5% to its other affixes' values                   |

Patina stays with the item when it is traded, so a friend's hand-me-down boots come broken in. It
is a reason to keep a good item rather than replace it with one 3% better, which crafting wants too.

## Implicits: what a base is

Implicits come with a base and make it a sidegrade rather than a number. Ideas for the first outfits:

| Base                  | Implicit                                                        |
| --------------------- | --------------------------------------------------------------- |
| Bartender's Waistcoat | (exists)                                                        |
| Courier's Runners     | The first 2 s after leaving a rift's start: +30% movement speed |
| Dredger's Waders      | Slowing ground (water, chill) slows you 50% less                |
| Lineworker's Gloves   | +20 static resistance; static build-up on you is 25% slower     |
| Gardener's Smock      | Healing you receive is 10% stronger (Mending)                   |
| Gala Gown             | Enemies that hit you are taunted towards you for 1 s            |
| Any back piece        | +2 bag cells (saddlebags carry)                                 |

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
- **Alignment weights** for damage types, from `statDraft.md`.
- Everything else is an item reaction, like the curios.

## The first set to build

For MVP-2's drops, the smallest set that already plays differently:

- Prefixes: Edge, Charge, Precision, Haste, Plate, Vigour, Weather, and Movement on feet and hooves.
  These are plain stats the engine has.
- Suffixes: of the Sidestep, of Planting, of the Opening, of Nerve, of the Harvest, of the Leech, of
  Last Orders, of the Lifeline. Rhythm, state, recovery and co-op, two each.
- One patina: Broken-in, on boots and hooves, to see if growing gear feels as good as it sounds.

Shock's halves, alignment and the rest come with the systems they need.

Built (2026-12-22), with the numbers above for every level for now: Honed, Charged, Keen, Cruel,
Measured, Brisk, Riveted, Padded, Hale, Stubborn, the four of Weather, Quick, Purposeful, Light and
Quiet, and the eight suffixes. Plate also rolls on feet and hooves, so that they can be legendary.
Left out, for a stat or fact the engine lacks: Weighted and Serrated (stagger and bleeding build-up),
Lingering and Wide (duration and area), Restless (time in combat), Oilskin (which resistance), and
Sure (poise). Broken-in waits for the user's thoughts on patina. Of the Opening follows the first hit
on each enemy with 40% of what it dealt again, as an extra hit that the enemy's defences don't take
from a second time. Of the Sidestep gives its 25% to the first hit that a skill used after the dodge
lands, within 1.5 s of it, and nothing else. Of the Lifeline throws its barrier as a friend falls
below 30%, not again while they stay below.
