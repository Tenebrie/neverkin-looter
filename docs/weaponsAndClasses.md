# Weapons and classes

The main work of MVP-3. The first part is the user's design of 2026-12-23, with ideas from their
partner. The second is the lead developer's proposal, which is only decided where it says so. Class and
body are separate, and of the first slice the rules, the hands and the moves are built.

## The user's design

- **Class and body are separate.** A witch can be a dryad, and a demoness can fight with dance ribbons.
- **The body decides which items someone wears,** and those items give a build its texture.
- **The body decides how someone dodges** (agreed with the user, 2026-12-26): a human rolls, a dryad leaps, and wings will flap. A
  class may add a dodge of its own, `otherDodges`, which its players can choose instead.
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
- **How a weapon strikes can choose the variation too** (`WeaponKindDef.strikes`), such as Aerial Slam, which thrusts far with whatever
  has a point and swings wide with all else (asked for by a player, 2026-12-27).
- **Skills that don't use the weapon,** such as a summon or a dodge, play a general cast and need no
  variations.
- **Two variations go to whichever skills they make sense for,** builders and spenders above all. Others
  may need one kind, or even one weapon, where that is fun and fits. The requirement must not limit
  creativity.
- **Every class has at least three weapon skills** (the user, 2026-12-27): a builder, a spender, and one more elsewhere, probably
  an offense skill. A weapon skill uses the weapon itself, so it swings the sword and fires the gun, and has a melee and a ranged variation.
  Another animation alone isn't enough. What comes out may be the class's own: a Hexdealer's gun can shoot cards.
- **Many skills need only one version for any weapon.** A skill that doesn't care about the weapon, such
  as the dancer pulling her threads, plays the animation that corresponds to the one in hand.
- **MVP-3 builds a few weapons,** which the lead developer may choose, or invent.
- Unsure: whether off-hand weapons take part in animations, and how.

### Bodies and flourishes

Also the user's, of 2026-12-23.

- **Bodies share attack animations as far as possible.** Human and deer reuse most or all of them. A few
  may differ, such as the deer rearing up.
- **Animal forms may be weapons.** A completely different body, such as a griffon, dragon or wolf, can
  bring its own animations for melee and ranged, as a weapon does. That is for later.
- **Whether a class adds a flourish to weapons,** such as silk behind a dancer's sword, is for the lead
  developer to decide. The petals of her dress may be enough.

## Proposal

Where this differs from the user's parts, those hold. The user has seen the entries on scaling, mixed weapons, off-hands and the full bar, and cleared the first weapons to be built, without deciding on each entry.

- **The weapon decides the scaling** of skills that use it: attack damage for a pistol, spell power for a
  staff. Skills that play a cast have a scaling of their own.
- **With a mixed weapon the player picks the variation.** Both fit, which is what is special about it.
- **An off-hand has no attack animations,** unless a skill asks for its tag, such as thread. Its tags
  count, so a sword and a pistol allow both kinds of skills. If both variations fit, the main hand
  decides. Two similar weapons may take turns.
- **Any weapon gives a working bar.** Each class can build and spend with melee and with ranged, by two variations or by a skill that takes any weapon, which a test checks. A skill that doesn't fit the weapon stays on the bar, greyed out, and says why.
- **Animations go by grip.** Weapons that are held alike share them: blades, poles, fists, handguns, staffs,
  decks and needles. The last two are mixed, and do melee and ranged ones. Every move plays on every body
  that has two arms, also those that a class brings, and each body translates them for its legs.
- **No mana, but one resource per class, as in Diablo 3** (agreed 2026-12-23, "one\*"). Builders fill it
  and spenders spend it. All three classes nearly work like this already, with cards, sap and ribbons.
  Items that suit every class speak of roles, such as "your spenders …", rather than of a resource.
- **Seven roles on seven keys:** builder LMB, spender RMB, nuke Q, utility E, ultimate R, dodge Space,
  defense 1.
- **Weapons for MVP-3** (agreed with the user, 2026-12-24), each with a base for item levels 1 to 5 and one
  from 6 on: sword (Harbour Cutlass, Tidewarden's Sabre), rapier (Fencing Foil, Swordcane), spear (Ash
  Spear, Boathook Pike), handgun (Flare Pistol, Rivet Gun), staff (Lightning Staff, Pylon Staff), tarot
  deck (Tarot Deck, Gilded Arcana) and needle (Silver Needle, Sailmaker's Needle). Thread comes after
  them, and the rifle can wait. Axes and knives are gone.

First slice, to find out whether it works: one builder in both variations, with sword, spear, handgun and
staff, on the human and the deer body. Built.

## Open

- Whether bodies differ in more than their slots, and how to keep the number of slots fair.
- Whether a skill may override how two weapons take turns (TASK-68).
