# Builds: three layers of mechanics

How skills, talents and items work together, as the user described it on 2026-12-21. The aim is the
moment of "does this stupid thing work with that stupid thing, to make it twice as stupid?": a
player notices something new and improves or expands their build.

## The three layers

1. **Skills are containers of mechanics.** Without its flavour and effects, a skill is a few
   mechanics. For example, one that deals physical damage and burns everything in an area has three:
   physical damage, burning, and an area. On their own they mean little. It gets interesting when
   layers are added.
2. **Talents change mechanics.** The talent tree is the layer that may act on a skill's mechanics. It
   adds, removes or changes them: "Skill X also deals curse damage", "Whenever you burn something, you
   also knock it back". Talents give a character access to mechanics it didn't start with.
3. **Items exploit mechanics.** Items interact with mechanics wherever they come from: "Enemies you
   burn also explode", "Your curses spread among enemies", "A cursed enemy takes double physical
   damage". Anyone can wear an item, so an item is worth something to every build that can reach its
   mechanic.

Variety comes from giving access to different mechanics, and letting items act on them.

### Where Path of Exile differs

From the user's experience: there, support gems need tags that a skill already has, so they rarely add
a mechanic, and some mechanics can only be reached one way. Frenzy charges, for example, come almost
only from consuming a parry's debuff, and a skill can't be made to cause bleeding just to set that off.
Mechanics that can be added, such as Arcane Surge, are dead ends: they grow in percentages, but
nothing triggers off them or changes what they do. Here, adding a mechanic is the point, and every
mechanic should have things that use it.

## Power comes from the baseline

Raw power comes from the class, levels and item bases: a weapon's damage, attack and spell power,
armor. Affixes add next to no general power, because an affix of "more damage" would always be the best
one: Might, which does, stays at a few percent. They are situational ("your burns deal more damage") or mechanical ("your burns have a 10%
chance to spread"), the more interesting the better.

## Every class reaches much of the vocabulary

Each class reaches a large part of the mechanics, from the start or through talents, but not all of
them. So many items are worth something to many classes, each for its own reason.

## What follows from it

Proposals that came with it, still to discuss:

- **A small, shared vocabulary of mechanics.** Items can only name mechanics that many skills share:
  damage types, their effects (bleeding, burning, chill and freeze, charge, poison, daze), areas,
  projectiles, curses, summons, dodges, kills. A mechanic only one skill has can't be built around.
- **A mechanic is the same whoever applied it.** What interacts with a mechanic also interacts with it
  when another player, an item or a monster applied it. A skill or item that cares whose it is says
  so in its text, such as "enemies you pinned".
- **Mechanics are visible.** A player can only notice a combination if skills and monsters show what
  they deal and apply. Tooltips list a skill's mechanics, in the same words that items use, and show
  its numbers with every stat counted.
- **Effects set off by effects stop there.** When items react to mechanics that items cause, they can
  set each other off without end, such as an explosion that burns, and burning that explodes. Running
  out of enemies stops it too, but not soon enough. A rule like the static strike's, whose hits leave
  no further effects, or a limit of one step, keeps that in check.
- **In code,** skills declare their mechanics as data, and the engine announces when one happens
  (something was burned, a cursed enemy died). Talents and items listen and react, each defining its
  own behaviour, the way `DamageTypeDef.onHit` and `Reactions` already do.

## How a skill's text reads

The user is still working this style out (2026-12-22). The player skills follow it.

- Short sentences, with what the skill does first.
- Named effects are keywords, such as Pinned, and aren't explained in place. Whatever shows as a
  keyword is a general mechanic that any skill, item or monster can use.
- Names of stats and effects have capitals, such as Precision or Pinned. Keywords that are ordinary
  words don't, such as stationary, low health or more: they have `isPlainWord` in the glossary.
- No base durations: a keyword's explanation says how long it lasts. A skill that changes that says so.
- A special case, such as what happens to airborne enemies, gets a paragraph of its own.

## Open questions

1. **Where the rest of the stats come from**, so that players don't choose between stats and
   mechanics: levels alone, a passive tree, a second talent tree, or one tree with a major mechanical
   node every few levels and stats between them.
2. **Better bases and good affixes.** If power is in the base, a better base must not mean giving up
   the affixes a build relies on. Moving affixes to a new base could be part of rarity as investment.

## Too good is fine

The user's rule (2026-12-22): a combination that is fun to abuse stays. It is only weakened when it
causes a real problem, such as frame rates that collapse. So a skill that rains stars because of one
long cooldown is a find, and not a bug.
