# Weapons and classes

The main work of MVP-3. The first part is the user's design of 2026-12-23, with ideas from their
partner. The second is the lead developer's proposal, which is not decided. Nothing is built.

## The user's design

- **Class and body are separate.** A witch can be a dryad, and a demoness can fight with dance ribbons.
- **The body decides which items someone wears,** and those items give a build its texture.
- **Skills and classes aren't bound to weapons.** Weapons are general, and mechanically a set of tags.
- **Tags decide which affixes can roll.** A fire staff is _magic, fire, burn_. An elemental staff is
  _magic, fire, cold, electric_ and so on, for hybrid builds. A rapier is one-handed and has
  _single-wielding_, for affixes that say "… while your off-hand is empty".
- **Skills adopt what the weapon does.** The same skill could be a strike, a swipe or a projectile. The
  next section says how.
- **A class is its skills and talents.** Skills have roles: builder, spender, nuke, defense, utility,
  ultimate, and perhaps dodge, with a few themed ones. The first target is two per role and class.
  Players combine them freely, and one of each is what we expect. Talents change how skills work and how
  mechanics interact.
- **Defense isn't the dodge.** It is a button with a cooldown for when things go south, such as a shield
  block or a tank's invulnerability, and not something to use all the time.
- **Attack damage and spell power both stay.** Skills scale with one or the other, so a witch with a
  hatchet uses what scales with attack damage.
- **Nukes have cooldowns, and spenders don't.** Any "always" here means "unless stated otherwise".
- **A general resource such as mana** probably doesn't hurt. What each class has now could stay as its
  own resource, with interesting effects.

### How skills and weapons meet

The user's second part, also of 2026-12-23.

- **Every weapon is melee, ranged or mixed,** which means both. Examples, not a list to build: sword (one
  or two hands), spear (two, melee), rapier (one, melee), handgun (one, ranged), rifle (two, ranged),
  tarot deck (two, mixed), needle (one, mixed), thread (off-hand), and a staff of one or more elements
  (ranged).
- **Melee and ranged each have a set of animations.** For example thrust, slash, overhead and powerful
  strike for melee, and quick shot, wide shot and powerful shot for ranged. Every weapon can play all
  those of its set, and similar weapons may share them, such as sword and rapier.
- **A skill names the weapon tag it needs,** such as melee, ranged or only rifle, **and the animation.**
  The weapon decides how that looks: a quick shot is a quick pew from a pistol and a light swish of a
  staff.
- **A skill for both has two variations,** technically separate skills, and the one that matches the
  weapon is shown. They may differ in what they do and deal. This is decided for each skill.
- **Skills that don't use the weapon,** such as a summon or a dodge, play a general cast and need no
  variations.
- **Basic skills, such as builders and spenders, should allow both.** Others may need one kind, or even
  one weapon, where that is fun and fits. The requirement must not limit creativity.
- **MVP-3 builds a few weapons,** which the lead developer may choose, or invent.
- Unsure: whether off-hand weapons take part in animations, and how.

## Proposal

Where this differs from the user's second part, that part holds.

- **Weapons have tags and a form.** Tags only decide affixes. The form is how it hits: thrust, swipe,
  shot or bolt. Systems never check for a tag.
- **Two kinds of skill.** A weapon skill takes its shape from the form, and only says what its hits do.
  A class skill has its own shape, and takes the weapon's power, damage types and affixes. Of a class's
  two builders, one could be of each kind.
- **Weapon skills scale with the power that the weapon has:** attack damage with a hatchet, spell power
  with a staff. Class skills have a scaling of their own. Each class needs some of both, or half of the
  weapons are wrong for it.
- **No mana, but one resource per class, as in Diablo 3** (agreed 2026-12-23, "one\*"). Builders fill it and spenders spend it. All
  three classes nearly work like this already, with cards, sap and ribbons. Items that suit every class
  speak of roles, such as "your spenders …", rather than of a resource.
- **Seven roles on seven keys:** builder LMB, spender RMB, nuke Q, utility E, ultimate R, dodge Space,
  defense 1.
- **Animation goes by gesture and grip.** A skill names one of about eight gestures, such as thrust,
  throw or spin. A weapon says how it is held. Each body knows how to do each gesture.
- **A class has a visible mark on any body,** such as cards in the air, sap and vines, or ribbons.

First slice, to find out whether it works: one weapon skill and one class skill, with a rapier, an axe
and a pistol, on the human and the deer body.

## Open

- What the classes of Briar and Moiré are called, now that those are names of people.
- Whether bodies differ in more than their slots, and how to keep the number of slots fair.
- Whether a class can be changed freely.
