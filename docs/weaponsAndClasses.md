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
- **Skills adopt what the weapon does.** The same skill could be a strike, a swipe or a projectile. How
  is still open.
- **A class is its skills and talents.** Skills have roles: builder, spender, nuke, defense, utility,
  ultimate. The first target is two per role and class. Players combine them freely, and one of each is
  what we expect. Talents change how skills work and how mechanics interact.
- **A general resource such as mana** probably doesn't hurt. What each class has now could stay as its
  own resource, with interesting effects.

## Proposal

- **Weapons have tags and a form.** Tags only decide affixes. The form is how it hits: thrust, swipe,
  shot or bolt. Systems never check for a tag.
- **Two kinds of skill.** A weapon skill takes its shape from the form, and only says what its hits do.
  A class skill has its own shape, and takes the weapon's power, damage types and affixes. Of a class's
  two builders, one could be of each kind.
- **One power, from the weapon,** in place of attack damage and spell power. Otherwise a witch with a
  hatchet is a trap.
- **Mana runs the builders and spenders, and replaces most cooldowns.** Defense and ultimates keep
  theirs. Cards, sap and ribbons stop being a price and become what makes a class play differently.
- **Six roles on six keys:** builder LMB, spender RMB, nuke Q, utility E, ultimate R, defense Space,
  which makes each class's dodge its defense.
- **Animation goes by gesture and grip.** A skill names one of about eight gestures, such as thrust,
  throw or spin. A weapon says how it is held. Each body knows how to do each gesture.
- **A class has a visible mark on any body,** such as cards in the air, sap and vines, or ribbons.

First slice, to find out whether it works: one weapon skill and one class skill, with a rapier, an axe
and a pistol, on the human and the deer body.

## Open

- What the classes of Briar and Moiré are called, now that those are names of people.
- Whether bodies differ in more than their slots, and how to keep the number of slots fair.
- Whether a class can be changed freely.
