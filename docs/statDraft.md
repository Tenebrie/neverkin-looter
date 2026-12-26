# Stats: a first draft

A proposal for discussion, of which a first version is built: the attack and spell lanes, critical
hits, haste and tempo, damage types and their themes, armor, resistances that wear down, barrier, and
the effects of each type. Force and spirit have no effect yet, and recovery is not discussed.

## What it aims for

- **Each stat answers one question, and does it differently from the others.** Two stats that both
  just mean "more" are one stat too many. A player should be able to say why they want one over another.
- **Few stats, read at a glance.** About twenty in all, grouped into damage, defence and recovery. Most
  items roll from a smaller core. The rest give builds their shape.
- **Additive within a group, multiplied across groups.** Ten pieces of "+% damage" add up, and are
  then multiplied by critical hits, then by speed. A balanced build therefore does well without any
  arithmetic, and a lopsided one finds that its next point of the same stat counts for less.
- **Different players gear differently.** Attacks and spells grow from different stats, so that a
  martial player and a caster look for different things in the same drop. Nothing forces a lane, and
  hybrids are possible.
- **No tax stats.** Nothing has to be capped before the game is fun, the way resistances are in
  Path of Exile. Every defence helps, and none is required.
- **No main attribute.** Strength, dexterity and intelligence would only stand between items and the
  stats they lead to. With classes that each have their own skills, they would add a step and nothing
  more. Diablo 3 showed that one number that does everything is dull.
- **Co-op stats protect, heal and control, but don't multiply damage.** See co-op below.

## As a player, I want to deal more damage

### Two lanes: attacks and spells

- **Attacks grow with the weapon:** its damage and its attack speed, plus flat attack damage from other
  items.
- **Spells grow with spell power:** a flat number from items, most of it on caster items and caster
  weapons.
- **A skill has a ratio for each of its parts,** as in League of Legends: a lunge might deal 140% of
  attack damage, and the burn it leaves 40% of spell power. Some skills lean one way and some the
  other, so the same class can change lanes by changing skills, or build both.
- **Statuses have two halves as well** (the user, 2026-12-21): the attack side is what the blow
  does now, the spell side what lingers, spreads or grows. Shock is the first, and built: attack
  damage fills its buildup, and spell power makes its strikes. A hybrid gets both, and two players
  can share the work. The others follow if it plays well; a first sketch: burning hotter or
  spreading, freeze shattering harder or lasting longer, bleeding deeper or feeding health back,
  poison more or weakening more, stagger longer or pushing. A status keeps the power its giver had when given.
- **Converting one into the other** is for unique items later, and can turn a caster item into a
  martial one.

### Weapons are types, not class items

- **Anyone can use any weapon.** A type leans towards a lane: a spear towards attacks, a deck of cards
  towards spells, a pistol towards both.
- **A weapon's power is in its base, not its affixes.** A white weapon of a higher tier is an upgrade.
  The affixes decide what it is good for, and no single affix is one that everyone needs. That avoids
  Path of Exile's weapons that are worthless without high physical damage, or high spell damage.

### Item families

- **A family decides the split:** its lanes, its budget between defence and offence, and its damage
  types. A plated coat is all armor, a duelist's coat armor and attack damage, and a witch's robe resistances
  and spell power. The name tells which lane a drop is for.
- **A family has bases of higher levels,** which are roughly upgrades: the main stats go up. They may
  have implicits that are sidegrades.
  What an outfit or a family is known for goes for all of its bases, so that a shopkeeper who loves Gala
  loves the higher ones too (the user, 2026-12-24). An outfit that has such bases lists them in its own
  file, which is where shopkeepers' tastes look. Single items they love, such as hats, need a family first.
- **Players improve and craft their own gear,** so that an item can feel made, not only found. Rarity
  may be something put into an item rather than something it drops with, and it may raise the base
  stats too. That is the rarity discussion.

### Damage types

- **Alignment decides the types** (the user's, 2026-12-22). 30% Fire alignment makes 30% of the damage
  fire. Items add theirs up, and some weapons have their own: a fire staff 100% fire, a flaming spear
  30%.
- **Martial weapons are weakly aligned,** with physical or kinetic: it only fills what the rest leaves
  of 100%. A spear with 30% Fire alignment deals 70% physical and 30% fire, and at 100% the physical is
  gone. It gives way only to other types (the user's, 2026-12-26): 50% Cold gloves add to a weakly cold weapon instead of
  replacing what is cold already. Above 100%, the types share it out. Few items or skills align with physical or kinetic
  outright.
- **Most skills take the mix of the gear,** and some have a type of their own. An exploding projectile
  cast from a fire staff is a fireball. Cast from a pistol it is still a spell, but kinetic and fire.
- **The effects take the theme of the main type.** Themes already work this way: an effect draws with
  whatever theme it is given. Turn the skills to cold, and they look cold.
- **Each type leaves an effect of its own,** so that the choice matters without resistances. Most
  build up, and do something when they reach a threshold:

| Type             | From                                     | Leaves behind                                                                                                                     |
| ---------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Kinetic**      | bullets, arrows, anything thrown or shot | Stagger: wears down stamina, towards a stun. Grows with the projectile's speed and weight.                                        |
| **Physical**     | blades, spears, fists: landing the blow  | Cuts, then Bleeding: damage over time, once more for every time that it breaks out.                                               |
| **Fire**         |                                          | Heat, then Burning: damage over time that stacks and melts armor and weapons, so both are worth less.                             |
| **Cold**         |                                          | Chill: slows more and more, up to a freeze.                                                                                       |
| **Static**       |                                          | Buildup, from attack damage. The first fill zaps and shocks; then it fills twice as fast, and each fill strikes with spell power. |
| **Nature**       | poison                                   | Toxin, then poison against the target's current health: it deals less and takes more. At 100% it dies.                            |
| **Force**, rare  | magic used directly, without a form      | Soulrend: drains the target's resource. With none left, it drains health into the caster's resource.                              |
| **Spirit**, rare | for shamans                              | Delirium: nothing until it passes a threshold. Then the target is helpless, and spirit effects can use it, as mind control.       |

Physical and kinetic work together: a blade opens the wound, and a
bullet makes it worse.

**Poison is a race against the immune system.** Each second the target clears a tenth of the poison in it, so
what counts is poison per second: the pool settles at ten times that, and once the target's health falls to meet it,
it dies. (Suggested by the lead developer on 2026-12-26: it cleared 2% of maximum health before, so a small
monster died of one outbreak, and a boss never felt any.) A build that brings more gets its target sooner, and one that
doesn't never will. It measures against current health, so friends' hits help it, and a boss with
more health for more players needs more poison by itself.

**Static is shared, and against the big:** every static hit adds a base and a share of the
hitter's attack damage to the target's buildup, so attack speed fills it faster, and anyone's hits
add up. The first fill gives Shock and a zap, half a strike on that target alone. While shocked, it fills twice as fast, and
every fill strikes the target for the spell power of all who filled it, each by their part, and a third of that jumps to its friends nearby, split evenly. With nobody near, the target takes all of it, so a strike deals as much to a crowd as to one (agreed with the user, 2026-12-26).
Whoever completes it gets the credit. It reaches further with more spell power. The strike starts the buildup
over, and every static hit renews Shock. Bosses build up half as fast, and it drains slowly a few seconds after the last static
hit. Small monsters die before they are shocked; big ones are struck again and again. First numbers,
in `ailments.ts`: 14 + 30% of attack damage a hit, strikes of 50% spell power, 2 m and 0.025 m for
each point of spell power, up to 5 m, Shock for 4 s, draining 3 s after the last hit, by 10 a second.

**Bosses build resistance:** each freeze, stun or delirium makes the next one take more. A boss can be
controlled, but not locked down.

**Fire's melting and poison's weakening help friends,** which Exposure was dropped for. They are
fine because they are bounded: armor melts down to nothing and no further, and poison is tied to the
target's health.

**Force and spirit are rare.** Few items and skills have them, and among monsters only a few chosen
bosses. A unique could turn soulrend around, pushing mana into the target until it bursts.

**Monsters deal damage types too,** at least the elemental ones, where they fit. What that means for
defence is the next discussion.

### What multiplies

**lane (attack or spell) × (1 + increases) × critical hits × speed**

1. **Increases: +% damage.** Everything adds up here, including the tagged kinds: attacks, spells,
   fire, spears, cards, damage over time.
2. **Critical hits.** **Precision** is the chance, and **Ferocity** the extra damage.
3. **Speed.**
   - **Haste:** skills are used faster. For attacks it multiplies the weapon's speed.
   - **Tempo:** the rate at which cooldowns recover. At +100% they recover twice as fast, so half the
     time is spent waiting.
   - **Charges:** one more charge for skills that have them.

   Attacks are used again and again, and spells tend to wait for cooldowns, so the lanes lean to
   different speed stats by themselves. **Momentum** (haste that builds while you keep hitting) and
   **rhythm** (hits take time off cooldowns) are kept as ideas for talents and uniques, not as stats.

**Reach** helps too, without being a group of its own: bigger areas, longer effects, and more
projectiles.

### Two weapons

Hits take turns, each with its own weapon's damage, speed and effects, and holding two gives 30% more
attack speed. Spell power and alignment come from both. Two-handed weapons get a bigger budget, to stay
even. Skills tied to weapon sets, as in Path of Exile 2, are an idea for later.

### Co-op: more monsters, not tougher ones

Raising monster health for each player breaks breakpoints: what kills in one hit alone doesn't in a
group, and a player on their own in a group game feels weak. Damage buffs for others make that worse,
because they count once for each friend. Proposed instead:

- **Normal monsters keep their health, and packs grow.** A pack's size is decided when it wakes, by
  the number of players near it. A hit that kills alone still kills, effects on kill work the same, and
  a player away in another room meets packs sized for one. Loot follows the number of
  units, see `progression.md`.
- **Elites and bosses get more health** for each player in the fight. When someone joins or leaves,
  the boss keeps the share of health it has left.
- **No stats that multiply friends' damage,** so Exposure is gone. Co-op stats give friends what doesn't
  multiply against health: barrier, healing, control and movement.
- **The cost:** four players together meet four players' worth of monsters, so the number awake at
  once needs a limit for performance.

## As a player, I want to survive hits

Monsters deal the same eight types as players. Armor stands against weapons, and resistances wear down
as they are used, so that none of them is a cap to reach. **What makes each type different to
face is its effect,** and that is where the variety in defence is.

### Layers

| Layer          | Against              | How it works                                                                                                                    | Strong against          | Weak against              |
| -------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ------------------------- |
| **Health**     | everything           | The pool everything else protects.                                                                                              | nothing in particular   | nothing in particular     |
| **Armor**      | physical and kinetic | A share of each hit is taken off: `armor / (armor + 5 × hit)`. 50 armor halves a hit of 10, but takes only 9% off a hit of 100. | claws and swarms        | a sniper's shot           |
| **Resistance** | its own type         | Takes a share off each hit of its type, and wears down as it does. Can pass 100%. See below.                                    | short fights            | long fights               |
| **Barrier**    | everything           | A second bar over health, taken first. It fills up again after 4 s without being hit.                                           | big hits, one at a time | being hit without a pause |
| **Poise**      | stagger              | More stamina, so that staggers and pushes hold for less. Briar is heavy already.                                                | kinetic                 | damage                    |
| **Agility**    | (avoids)             | Faster movement and dodges, more dodge charges. Nothing is avoided by chance.                                                   | what can be seen coming | what can't                |

**Armor, Resistance and Barrier each fail in a different way:** armor against big hits, resistance
in long fights, and barrier against hits without a pause. Each is strong where another is weak.

Barrier also gives a reason to step back from a fight for a moment, and fits the setting as rare,
patched-up shield technology. Kinetic hits tend to be big, so gunners get through armor and
claws don't, without a rule saying so.

Force and spirit come only from a few chosen bosses, so no stat defends against them. Their fights are
the defence: what to dodge, and when.

### Resistances wear down

Each type has a resistance: a share of each hit of that type that it takes away. As it takes damage,
it wears down for a while: **each point of resistance holds a set amount of damage,** its _factor_.

- With 50% cold resistance and a factor of 25, a cold hit of 100 deals 50, and the other 50 wear the
  resistance down by 50 / 25 = 2 points, to 48%. The next hit is taken a little less.
- **It can pass 100%.** At 200% every cold hit is taken away completely, until it has worn down to
  100%, and from there it starts letting damage through. That is the fun of becoming immune: for a
  while.
- **All in all, a resistance holds resistance × factor of damage,** whatever its size: it is a pool.
  Above 100% it is used up at full rate, and below 100% more and more slowly, so it never quite runs
  out.
- **It refills** after a few seconds without a hit of its type, and by recovery effects.
- **The factor** could come from maximum health, so that 100% holds one health bar of its type. A stat
  could raise it later.
- **In the setting** it is ablative: shielding that burns away as it protects.

Elemental resistances are common on items. Physical and kinetic ones are rare, because armor covers
them, and force and spirit ones are only on uniques. The order of a hit is armor, then resistance,
then barrier, then health.

**What to show:** a type's resistance shows on the health bar only while it is worn down, as a small
mark in its colour, and passing below 100% cracks it with a small effect, because that is when
immunity ends.

### The effects, when they hit us

Monsters never take a player's character away for long. Effects that would lock a monster down stop
short of that on a player:

| Type     | On a player                                                                                                                                             | What helps                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Physical | Bleeding, made worse by more physical hits.                                                                                                             | Armor, and not standing in the crowd                  |
| Kinetic  | Stagger, as today: stamina, then a short stun.                                                                                                          | Poise                                                 |
| Fire     | Melts armor for a while. Fire monsters are the answer to an armor build, and fire resistance is the answer to them.                                     | Fire resistance, and stepping out of the flames       |
| Cold     | Chill slows, more and more, but never freezes a player.                                                                                                 | Cold resistance, Agility                              |
| Static   | Buildup and Shock, as on monsters, and the strikes also hit friends nearby. A dodge sheds the buildup, not Shock.                                       | Static resistance, dodging in time, and spreading out |
| Nature   | Poison weakens: less damage dealt, more taken. It never kills a player outright. Healing pushes it back, because it is measured against current health. | Nature resistance, and any healing                    |

Static is a co-op effect: a shocked player should step away from friends, or dodge before it strikes.

**Items may also help against one type's effect,** as an implicit or a sidegrade, such as an insulated
coat that slows static.

**Monsters have Armor and resistances too.** Armored brutes reward big hits, and a frost elemental
is immune to cold until its resistance is worn through: no immunity is for good. Armor gives slow heavy
weapons and fast light ones a reason to exist side by side, and it is what fire's melting works on.

### How do I know I have enough?

- **The character sheet answers in hits, not percentages.** "A brute's slam: 60, you lose 38. A
  spitter's fire: 25, you lose 19." It uses monsters of the rift you are going to, or were last in, so
  that it means something.
- **"What hit me" after dying:** damage by type, what Barrier absorbed, which effects were on you, and
  the three biggest hits with their sources. That tells you which layer was missing.
- **The health bar shows Barrier as a layer over it,** and damage numbers on you show the type in its
  colour.

## As a player, I want to recover

Health doesn't come back by itself, so recovery is where most of the choices are. Each way suits a
different way of playing:

| Stat                        | How it works                                                    | Suits                                                     |
| --------------------------- | --------------------------------------------------------------- | --------------------------------------------------------- |
| **Leech**                   | Heals a share of the damage you deal, up to a limit per second. | someone who keeps attacking, and does well against bosses |
| **Harvest**                 | Heals a set amount on each kill.                                | someone who clears packs; does nothing against bosses     |
| **Natural Health Recovery** | A little health per second, always. More out of combat.         | someone careful, who takes few hits                       |
| **Mending**                 | +% healing received, from every source.                         | groups, and Briar's sap                                   |
| **Nurture**                 | +% healing given to others.                                     | supports; it scales Sapflow                               |

Leech and Harvest complement each other: one is strong against bosses, the other against packs.

**Consumables that are used up are out,** and so are healing potions. Anything to drink refills, for
example between rifts, like the elixirs of The Witcher 3. That is for the recovery discussion.

Each class already has recovery of its own, and items can lean into it: Briar heals what is done to
her, with sap that comes from being hurt, and the witch heals by hitting, through Wither and Leech
Bomb. Items give both of them a way into the other's kind, if they choose it.

## What each slot rolls

Each slot has an identity, so that a slot also suggests what to look for in it:

| Slot                      | Always (the base)     | Leans towards                                              |
| ------------------------- | --------------------- | ---------------------------------------------------------- |
| Weapon                    | damage or spell power | Increases, Precision, Ferocity, Leech                      |
| Off hand                  | depends on the item   | a focus: tagged increases, Tempo. A shield: Armor, Barrier |
| Hat                       | a resistance          | Precision, Tempo, resistances                              |
| Chest                     | Armor                 | Health, Armor, Natural Health Recovery                     |
| Legs, or the second boots | Armor                 | Health, Agility, Poise                                     |
| Feet                      | Armor                 | Agility, Poise                                             |
| Gloves                    | Armor                 | Haste, Ferocity, Leech                                     |
| Belt                      |                       | Barrier, Harvest                                           |
| Back (cervitaur)          | Armor                 | Barrier, Poise, and room in the bag                        |

**Bodies need a fair budget.** Briar's second pair of boots stands in for the human's legs, and her
back slot for nothing, or for what saddlebags add to the bag. Each body's slots should add up to about
the same in total.

## Rarity, briefly

White: only the base. Magic: one or two stats. Rare: three or four. Unique: a fixed set with an effect
of its own. That is the next design question, after this one.

## Open questions

1. **Resources:** soulrend drains mana, and today only Briar has a resource, her sap. Does every class
   get one, and do monsters? The user will think about it: ask again later.
2. **Resistances:** the factor is 1% of maximum health, raised by Fortitude. They start to come back
   3 seconds after the last hit of their type, by 5% of maximum health a second, raised by
   Natural Resistance Recovery. How far a stat that works with resistances can go is still
   to explore, such as what is absorbed feeding something else.
3. **Rarity as investment:** what is put into an item, and where it comes from.
4. **Levels** exist, with skill points and talents. What a level gives besides those is still open.
