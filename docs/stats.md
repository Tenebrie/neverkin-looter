# Stats: the ideas behind them

Why the stats are as they are, from the first draft of 2026-12-21. The numbers are in the code and in the number workshop, the budget is in
`balance.md`, and what items roll is in `itemDesign.md` and `affixes.md`.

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

## Dealing damage

- **Statuses have two halves as well** (the user, 2026-12-21): the attack side is what the blow
  does now, the spell side what lingers, spreads or grows. Shock is the first, and built: attack
  damage fills its buildup, and spell power makes its strikes. A hybrid gets both, and two players
  can share the work. The others follow if it plays well; a first sketch: burning hotter or
  spreading, freeze shattering harder or lasting longer, bleeding deeper or feeding health back,
  poison more or weakening more, stagger longer or pushing. A status keeps the power its giver had when given.
- **Alignment decides the types** (the user's, 2026-12-22). 30% Fire alignment makes 30% of the damage
  fire. Items add theirs up, and some weapons have their own: a fire staff 100% fire, a flaming spear
  30%.
- **Martial weapons are weakly aligned,** with physical or kinetic: it only fills what the rest leaves
  of 100%. A sword with 30% Fire alignment deals 70% physical and 30% fire, and at 100% the physical is
  gone. It gives way only to other types (the user's, 2026-12-26): 50% Cold gloves add to a weakly cold weapon instead of
  replacing what is cold already. Above 100%, the types share it out. Few items or skills align with physical or kinetic
  outright.
- **Most skills take the mix of the gear,** and some have a type of their own. An exploding projectile
  cast from a fire staff is a fireball. Cast from a pistol it is still a spell, but kinetic and fire.
- **The effects take the theme of the main type.** Themes already work this way: an effect draws with
  whatever theme it is given. Turn the skills to cold, and they look cold.

**Poison is a race against the immune system.** Each second the target clears a tenth of the poison in it, so
what counts is poison per second: the pool settles at ten times that, and once the target's health falls to meet it,
it dies. (Suggested by the lead developer on 2026-12-26: it cleared 2% of maximum health before, so a small
monster died of one outbreak, and a boss never felt any.) A build that brings more gets its target sooner, and one that
doesn't never will. It measures against current health, so friends' hits help it, and a boss with
more health for more players needs more poison by itself.

**Bosses build resistance:** each freeze, stun or delirium makes the next one take more. A boss can be
controlled, but not locked down.

**Fire's melting and poison's weakening help friends,** which Exposure was dropped for. They are
fine because they are bounded: armor melts down to nothing and no further, and poison is tied to the
target's health.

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

## Surviving

**Armor, Evasion, Resistance and Barrier each fail in a different way:** armor against big hits, evasion against swarms, resistance
in long fights, and barrier against a big hit at once. Each is strong where another is weak.

### Evasion charges

- **A hit uses as many charges as it needs,** each of which takes a fixed amount off, and wastes what is left of the last one. Whoever has any
  evasion has two charges, and one comes back every 4 s, one after another, also in a fight.
- **It goes before all else.** What it takes completely never touched them: no status, no push, nothing that reacts to being hit. What it takes in
  part builds up its status in part.
- **Small hits are what it is bad at,** as each uses a charge. Unbothered lets those below an amount through instead.
- It isn't dodging, which is what skills such as the dodge roll do, and why Light is about Dodge Recovery.

### Health by level

Without any items, a player has the health of their body, which is 100 for humans and birds and 140 for a Cervitaur, times `getPowerFactor` of their level: 100, 187
at level 10 and 373 at level 20. That is what monsters of a rift gain in damage, so a hit takes the same share at every level. Health on items comes on
top as it is. What goes by maximum health grows along: what each point of resistance holds and refills, the most that Vampirism restores, how fast a status builds up, and
everything that heals a share. What restores a fixed amount doesn't, such as Natural Health Recovery.

### The barrier settles

- **It is generated all the time and fades by 20% of itself a second,** so it settles where both are equal: 5 a second settles at 25. The stat on items is that number.
- **Half of the way there takes 3.5 s,** from below and from above, and nothing interrupts it. So the first points are back fastest, and someone under fire has all that is
  generated, as there is hardly any to fade. That is why it is best in long fights and against many small hits.
- **Sealed has it fade more slowly,** so it settles as much higher but comes back no sooner.
- **What someone gets from others** comes on top at once, also without a barrier of their own, and fades the same way. So a barrier can be above where it settles.
- **It never breaks,** as it would do so all the time, and it starts from nothing after death and in a new game.

### Resistances wear down

A resistance takes a share off each hit of its type, and each point of it holds a set amount of damage before it is gone. It comes back some seconds after
the last hit.

- With 50% cold resistance and a factor of 25, a cold hit of 100 deals 50, and the other 50 wear the
  resistance down by 50 / 25 = 2 points, to 48%. The next hit is taken a little less.
- **It can pass 100%.** At 200% every cold hit is taken away completely, until it has worn down to
  100%, and from there it starts letting damage through. That is the fun of becoming immune: for a
  while.
- **All in all, a resistance holds resistance × factor of damage,** whatever its size: it is a pool.
  Above 100% it is used up at full rate, and below 100% more and more slowly, so it never quite runs
  out.

- **Fortitude makes each point hold more damage.** It takes no more off the first hit, but the resistance wears down less, and
  refills as many points a second. So it multiplies what resistance someone has and does nothing without any: with one piece it saves
  a point of health or two, and with resistance on every piece it keeps most of it through a third smash.
- **Armor comes before resistance** where both take from a hit, as with physical and kinetic ones. Armor costs nothing, so what it takes
  is wear that the resistance is spared.
- **Physical and kinetic resistance are for most of the monsters,** the others for their weather. What slams, bumps or throws deals kinetic
  damage (Brute, Floor Model, Doorbuster, Vendling), and what bites, tears or stabs deals physical.

`npm run shields` prints what a big hit, small ones and several big ones take in clothes of each kind.

### The effects, when they hit us

Monsters never take a player's character away for long. Effects that would lock a monster down stop
short of that on a player:

| Type     | On a player                                                                                                                                             | What helps                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Physical | Bleeding, made worse by more physical hits.                                                                                                             | Armor, and not standing in the crowd                  |
| Kinetic  | Dazed for 0.6 s, once it took two thirds of their health without a pause of 2 s. Harder every time, by composure.                                       | Armor, kinetic resistance and Fortitude               |
| Fire     | Melts armor for a while. Fire monsters are the answer to an armor build, and fire resistance is the answer to them.                                     | Fire resistance, and stepping out of the flames       |
| Cold     | Chill slows, more and more, but never freezes a player.                                                                                                 | Cold resistance, Agility                              |
| Static   | Buildup and Shock, as on monsters, and the strikes also hit friends nearby. A dodge sheds the buildup, not Shock.                                       | Static resistance, dodging in time, and spreading out |
| Nature   | Poison weakens: less damage dealt, more taken. It never kills a player outright. Healing pushes it back, because it is measured against current health. | Nature resistance, and any healing                    |

Static is a co-op effect: a shocked player should step away from friends, or dodge before it strikes.

## Not built

- **Packs that grow with the players near them,** and bosses with more health for more players, see Co-op above.
- **Harvest,** health for each kill, and **Nurture,** for healing given to others beyond Healing Power.
- **What fills resistances again by effects,** and what is absorbed feeding something else.
- **Force:** Soulrend drains the target's resource, and then its health into the caster's. **Spirit:** Delirium does nothing until a threshold, and then the
  target is helpless. Both are rare, and wait for the user's thoughts on resources.

### How do I know I have enough?

- **The character sheet answers in hits, not percentages.** "A brute's slam: 60, you lose 38. A
  spitter's fire: 25, you lose 19." It uses monsters of the rift you are going to, or were last in, so
  that it means something.
- **"What hit me" after dying:** damage by type, what Barrier absorbed, which effects were on you, and
  the three biggest hits with their sources. That tells you which layer was missing.
- **The health bar shows Barrier as a layer over it,** and damage numbers on you show the type in its
  colour.
