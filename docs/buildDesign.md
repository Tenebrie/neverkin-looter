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

## What follows from it

Proposals that came with it, still to discuss:

- **A small, shared vocabulary of mechanics.** Items can only name mechanics that many skills share:
  damage types, their effects (bleeding, burning, chill and freeze, charge, poison, daze), areas,
  projectiles, curses, summons, dodges, kills. A mechanic only one skill has can't be built around.
- **Mechanics are visible.** A player can only notice a combination if skills and monsters show what
  they deal and apply. Tooltips list a skill's mechanics, in the same words that items use.
- **Effects set off by effects stop there.** When items react to mechanics that items cause, they can
  set each other off without end, such as an explosion that burns, and burning that explodes. A rule
  like the static strike's, whose hits leave no further effects, or a limit of one step, keeps that
  in check.
- **Numbers and mechanics are different jobs.** Stats (see `statDraft.md`) make a build stronger;
  mechanics give it its shape. Which items roll mechanics, and how often, is part of rarity and is
  still open.
- **In code,** skills declare their mechanics as data, and the engine announces when one happens
  (something was burned, a cursed enemy died). Talents and items listen and react, each defining its
  own behaviour, the way `DamageTypeDef.onHit` and buff hooks already do.
