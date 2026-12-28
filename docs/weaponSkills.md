# Weapon skills

How a skill adopts what the weapon does. The idea is the user's, 2026-12-28: a weapon defines the pattern of its attacks, and a weapon skill takes that and
changes it, so that a shotgun or an assault rifle works with every one of them. The details are the lead developer's, and only decided where it says so.
All skills in the table below are built this way: `src/content/attacks/weaponAttacks.ts` has the attacks, and `defineWeaponSkill.ts` makes a skill of them. `weaponsAndClasses.md` has the rest about weapons.

## Agreed

- **A weapon says what its light and its heavy attack are** (the user). A skill never knows which weapon it is used with.
- **A weapon skill is a combo of those** (the user), such as light, light, heavy, with what it adds to them.
- **More than one shot is an implicit** (the user), such as "Shoots 6 pellets, each deals 75% less damage". So the weapon says itself what it trades.
- **Every class has three:** a builder, a spender and one more.
- **With two weapons, a heavy attack uses both at once** (the user), such as two overhead slams side by side, or two sweeps in opposite directions. Light ones take turns.

## What a weapon says

| Weapon        | Light                      | Heavy                              |
| ------------- | -------------------------- | ---------------------------------- |
| Spear         | a thrust, far and narrow   | a wide sweep that pushes back      |
| Sword         | a swing, near and wide     | a slash of almost a half circle    |
| Rapier        | a quick thrust             | a dash through everyone in a line  |
| Maul          | a slow, wide swing         | a slam, larger than any other      |
| Handgun       | a shot                     | a charged shot, which bursts       |
| Shotgun       | 6 pellets in a messy bunch | both barrels: twice as many, wider |
| Assault rifle | 3 shots, one after another | a long burst that sweeps           |
| Staff         | a bolt                     | a ball that bursts                 |
| Tarot deck    | a thrown card              | a fan of three                     |
| Needle        | a throw                    | a throw through everyone in a line |

Each is one of a few shapes, with its numbers: an area ahead, a spot ahead, or shots with a count, a spread and whether they pierce. The weapon also brings how it
moves, sounds and looks, and the words with which a tooltip begins, such as "Swing at" or "Shoot at".

It also says its **style**: `thrust`, `swing` or `shot`. That is all that a skill may know about it, so that it can have another name or icon with what is shot, and do something
else on a hit, see `isShot`. What is shot flies on without its user.

**Reach is close to the models** (the user, 2026-12-28), so that nothing is hit far beyond the blade: a sword swings 3.1 far and 90 degrees wide, a maul 3.3 and 140, a rapier thrusts 3.5, and a spear 4.1. Tables
below were measured before that.

**A shotgun's pellets fly almost straight** (the user, 2026-12-29), "closer to irl shotguns rather than game ones that shoot in a cone": a bunch 0.55 m wide that spreads by 11 degrees, and 0.95 m by 17 from both barrels.
Where each goes is chance (`Fan.bunch`).

**A rapier in either hand dashes,** and the other weapon strikes on the way. This came about by accident, and the user loves it: "don't you dare "fix" that". The dash gets as many times longer as its lane does with Area of Effect.

**Thrusts hit a lane** (the user, 2026-12-28), as wide at the weapon as at its end, since a cone looked odd: 1.2 wide for a rapier, 1.1 for its dash, which is 5.5 long, and 1.6 for a spear. That is as much ground as their cones covered.

**More Area of Effect covers exactly that much more ground,** also up close. A swing gets as much wider as longer, and the lane of a thrust a third as much, see `growArea`. Beyond a full circle, the rest goes into length.

**A heavy attack of its own for each melee weapon** (the user, 2026-12-28). Only a maul slams, and no heavy attack is bent to suit a skill.

- **Sword:** 3.3 far and 170 degrees wide. Two swords slash in opposite directions around the same middle, and cross in front.
- **Rapier:** everyone in the lane is hit at once, and its user dashes 4 m along it in 0.2 s, through enemies and up to a wall. Always as far, but only if the cursor is at least 2.5 m away as it hits.
  Otherwise they stay and hit the same lane. More area makes the lane wider rather than longer, and the dash never longer. With two weapons, the main hand decides whether it dashes.
- **Spear:** 4.1 far and 160 degrees wide. It pushes everyone 2 m away from its user, after whatever the skill does, so that this push counts. Heavy enemies are pushed less and bosses not at all, and as with any
  push, it interrupts whoever is not heavy.

They deal as much damage as the attacks before them against one, three and six enemies in front. Against six in a half circle around her, a sword deals 14 to 25% more in a combo and a spear 31%, as the slams
missed those at her sides. In exchange, nothing is hit beyond their reach any more, where the slams got 5.3 m far.

Where the attacks of the Warden and the Hexdealer differed, both have the Warden's, as those had been played for longer: the cut of a sword and the slam
of a spear land 2.5 ahead with a radius of 2.8, and the burst of a handgun has one of 2.2.

**A heavy attack winds up 1.69 times as long, recovers 1.43 times as long and deals 1.8 times as much,** as the third strike of Aerial Slam always has. So a combo is worth about the same with any
weapon, and a weapon differs by its reach, its shape and its speed.

## What a skill says

- **Its combo,** one of four: `'light'`, which goes on for as long as the key is held, `'allAround'`, which is one light attack in every direction at once and may have a cooldown, `'heavy'`, which is one attack and may have a cooldown, or `{ lights, buff }`, so many light ones and
  then a heavy one, which starts over after a moment without an attack.
- **How much each attack deals and how long it takes.** A heavy one after light ones deals more and takes longer, see `HEAVY`. A heavy one alone is as the skill says.
- **What happens as it takes effect** (`onStart`), whether or not it hits, such as a ribbon that comes home, and **where it lands** (`onLand`), such as roots. Both come once in each use, and with two
  weapons it is the main hand's that counts.
- **What happens to whoever is hit,** by a light attack, by a heavy one, or by both.
- **What happens once all of it has landed** (`onEnd`), such as a card that falls to the ground if anyone it hit is dead.
- **How far a single shot may miss** (`margin`), for a skill that has to hit. Swings, slams and fans are wide enough by themselves.
- **How it bends the attack otherwise:** wider, further, more shots, piercing, faster with each one in a row. Each shape knows what "wider" is for it. Not built yet, as no skill has needed it so far.

**All around,** a blade goes round once, as far as its light attack reaches. Single shots become 15, which hit each enemy once at most, and one of them goes straight to the cursor. Pellets become six times as many,
so that about as many as usual hit someone a few steps away.

**Ribbons** are tied to the weapon with `vfx.ribbons`: they fly behind what is shot, or hang on the blade. Of many shots, only as many have one as there are ribbons.

## Rules

- **Whatever happens on a hit, and what fills a resource, comes once for each attack and enemy,** however many pellets hit. Otherwise a shotgun is the best builder there is.
- **Damage and buildup count for every pellet,** as the implicit has made each of them smaller.
- **A skill can still have a version of its own** for one kind of weapon, where the general one feels wrong.
- **Bare hands** are a light and a heavy attack too, so that nobody is ever helpless.

## Two weapons

Agreed with the user on 2026-12-28, from their questions, and built on the branch `two-weapons`.

- **Light attacks take turns, and a heavy one uses both.** A skill says how with `twoWeapons`, one of two:
  - `double`, which goes without saying: two attacks at the same moment, each with its own shape, its full damage and its own element. Two slams land side by side.
  - `combined`: one attack with the damage of both added up, made of the elements of both by how much damage each brings. With two kinds of weapon, it has the shape of the main hand's
    (the lead developer), whoever's turn it was. No skill uses it yet.
- **A skill of only light attacks gets no more damage from a second weapon like the first,** as with Heartstrings (the lead developer). It gets their turns, elements and affixes. What a second weapon
  is worth comes from heavy attacks.
- **For the skill, both are one attack.** `onHit` comes once for each enemy, and `isFirst` once in all, however many weapons and shots hit. An item that does something once for each swing does it once too.
- **A heavy attack with both takes no turn,** so each weapon gets as many light ones.
- **Each light attack takes as long as its own weapon needs,** and a heavy one with both the average of the two. There is no attack speed for having two any more.
- **Each weapon attacks with its element,** and with the alignment that it rolled itself (the user). That of gloves and a hat goes for both hands. So 30% on a weapon, 30% on gloves and 40% on a
  hat are 100% in either hand, however many weapons there are. This holds for every skill that goes by weapons, and what doesn't has the average of both hands. The character sheet shows one alignment for each hand if they differ (the user).
- **Spell power is a stat like any other,** and that of both weapons adds up (the user). A one-handed weapon gives at most half of what a two-handed one does, so two are never worth more than a
  staff. A test checks it.
- **Taking a weapon off in the middle** leaves the attack to the other one, unless it was the main hand's and the other is of another kind. Then it stops, and is due again.

Skills that aren't built from attacks take turns at the average speed of both, unless they say `twoWeapons: 'inTurn'`. So a second weapon like the first gives them nothing.

Damage per second, measured on 2026-12-28 with plain weapons of the first level, against one and three enemies:

| Fabulous Draw with | Before      | Now         |
| ------------------ | ----------- | ----------- |
| One cutlass        | 16.3 / 49.0 | the same    |
| Two cutlasses      | 21.2 / 63.5 | 23.0 / 69.0 |
| One flare pistol   | 13.8 / 28.7 | the same    |
| Two flare pistols  | 18.0 / 37.4 | 19.5 / 45.7 |
| Cutlass and pistol | 19.7 / 49.7 | 21.2 / 56.3 |
| One foil           | 22.0 / 27.0 | the same    |
| Two foils          | 19.2 / 24.9 | 20.7 / 25.0 |
| Ash spear          | 13.9 / 29.9 | the same    |
| Lightning staff    | 16.9 / 37.2 | the same    |

So two of the same deal 41% more than one, a little less than the 47% of their attacks alone, as a card goes off once. Since then, its heavy attacks recover as quickly as those of the Warden, so it deals 3 to 5% more than this with any weapon.

The same for the Warden, on 2026-12-28 at level 5, before and after Aerial Slam became a weapon skill. The sap per second and the time of a combo are the same as before, but for a sword and a pistol together (11.3 and 11.2 sap).

| Aerial Slam with   | Before      | Now         |
| ------------------ | ----------- | ----------- |
| Ash spear          | 14.8 / 28.1 | 15.0 / 28.9 |
| One cutlass        | 16.8 / 50.3 | 17.0 / 50.9 |
| Two cutlasses      | 16.8 / 50.3 | 25.0 / 74.8 |
| One flare pistol   | 14.2 / 34.8 | 14.3 / 35.2 |
| Two flare pistols  | 14.2 / 34.8 | 21.1 / 55.5 |
| Cutlass and pistol | 15.6 / 42.3 | 22.9 / 64.3 |
| One foil           | 22.2 / 42.7 | 22.4 / 22.1 |
| Two foils          | 15.6 / 30.0 | 23.2 / 23.0 |
| Lightning staff    | 20.3 / 49.7 | 20.6 / 50.6 |
| Tarot deck         | 19.1 / 57.2 | 19.6 / 29.8 |
| Bare hands         | 7.5 / 22.5  | 7.7 / 22.9  |

52 Pickup and Judgement at level 5, on 2026-12-28, before and after they became weapon skills, against one and three enemies 2.2 m away. The cards spent per second are the same as before.

| With              | 52 Pickup before | Now           | Judgement before | Now         |
| ----------------- | ---------------- | ------------- | ---------------- | ----------- |
| Tarot deck        | 39.2 / 39.4      | 37.3 / 37.5   | 11.4 / 28.0      | 10.8 / 27.5 |
| Lightning staff   | 36.4 / 36.4      | 39.5 / 39.7   | 14.8 / 36.4      | 14.8 / 43.2 |
| Silver needle     | 26.5 / 26.7      | 30.3 / 30.5   | 6.5 / 15.7       | 7.0 / 21.1  |
| One flare pistol  | 24.9 / 25.1      | 37.3 / 37.5   | 5.4 / 13.1       | 7.9 / 23.8  |
| Two flare pistols | 24.9 / 25.1      | 37.3 / 37.5   | 5.4 / 13.1       | 12.0 / 35.9 |
| One cutlass       | 30.1 / 30.3      | 43.5 / 122.8  | 5.4 / 13.1       | 7.5 / 22.7  |
| Two cutlasses     | 30.1 / 30.3      | 43.5 / 122.8  | 5.4 / 13.1       | 11.1 / 33.6 |
| One foil          | 38.5 / 38.8      | 59.8 / 60.2   | 5.4 / 13.1       | 8.4 / 16.0  |
| Ballast Gun       | 42.2 / 42.4      | 111.7 / 112.0 | 5.4 / 13.1       | 13.6 / 26.1 |
| Ballast Gun, 5 m  | 42.2 / 42.4      | 41.9 / 111.8  | 5.4 / 13.1       | 8.8 / 23.7  |
| Bare hands        | 15.8 / 15.9      | 14.7 / 41.5   | 5.4 / 13.1       | 5.3 / 15.8  |

A whole fight with all three skills, Judgement whenever it is ready and 52 Pickup from a full hand until it is empty: one flare pistol deals 31.7 / 65.0 and two 38.0 / 84.1, which is 20% and 29% more. One
cutlass deals 37.3 / 110.0 and two 44.8 / 132.2, a deck 49.2 / 104.9 and a staff 52.2 / 126.4.

The Dancer's three at level 5 and Natural Nuisance at level 8, on 2026-12-28, before and after they became weapon skills, against one and three enemies 2.2 m away. Pirouette winds in four ribbons, and a
whole fight ties all six with Ribbon Lash, pulls them home with Heartstrings, and uses Pirouette whenever it is ready and four are out.

| With               | Ribbon Lash                | Heartstrings                | Pirouette                 | Natural Nuisance          | A whole fight               |
| ------------------ | -------------------------- | --------------------------- | ------------------------- | ------------------------- | --------------------------- |
| Silver needle      | 16.9 / 30.6 → 18.7 / 28.9  | 41.1 / 84.4 → 41.2 / 90.1   | 7.9 / 21.0 → 8.0 / 21.0   | 3.2 / 9.4 → 3.2 / 8.0     | 24.3 / 49.3 → 29.0 / 69.2   |
| One cutlass        | 21.7 / 39.2 → 23.6 / 71.4  | 51.1 / 102.7 → 51.3 / 121.8 | 9.9 / 26.3 → 10.0 / 26.4  | 4.6 / 13.4 → 4.5 / 13.3   | 29.6 / 58.5 → 39.5 / 102.3  |
| Two cutlasses      | 21.7 / 39.2 → 34.6 / 104.0 | 51.1 / 102.7 → 51.3 / 121.8 | 9.9 / 26.3 → 10.0 / 26.4  | 4.6 / 13.4 → 5.6 / 16.3   | 29.6 / 58.5 → 45.9 / 121.3  |
| One foil           | 28.7 / 52.1 → 31.5 / 32.0  | 67.5 / 135.1 → 67.9 / 131.0 | 11.9 / 31.6 → 12.0 / 31.8 | 5.8 / 17.0 → 5.5 / 14.3   | 39.3 / 78.4 → 48.4 / 97.2   |
| Two foils          | 19.8 / 36.0 → 32.1 / 32.4  | 47.4 / 96.2 → 47.6 / 93.5   | 8.6 / 22.8 → 8.7 / 22.9   | 3.9 / 11.5 → 4.6 / 10.6   | 27.6 / 55.4 → 39.6 / 75.0   |
| One flare pistol   | 18.4 / 33.3 → 20.0 / 49.9  | 43.2 / 86.5 → 43.3 / 93.4   | 10.7 / 28.4 → 10.8 / 28.5 | 5.0 / 14.6 → 4.9 / 14.5   | 27.1 / 56.7 → 32.8 / 81.3   |
| Two flare pistols  | 18.4 / 33.3 → 29.3 / 77.4  | 43.2 / 86.5 → 43.3 / 93.4   | 10.7 / 28.4 → 10.8 / 28.5 | 5.0 / 14.6 → 6.1 / 17.8   | 27.1 / 56.7 → 37.1 / 94.3   |
| Cutlass and pistol | 20.0 / 36.5 → 32.1 / 90.6  | 47.6 / 95.1 → 46.9 / 105.8  | 10.3 / 27.2 → 10.3 / 27.3 | 4.8 / 14.1 → 5.7 / 16.6   | 27.5 / 55.0 → 39.9 / 102.2  |
| Ash spear          | 20.8 / 36.3 → 23.1 / 43.9  | 59.1 / 124.6 → 58.9 / 114.8 | 11.1 / 29.5 → 11.2 / 29.5 | 3.6 / 10.6 → 3.6 / 10.5   | 31.7 / 60.8 → 43.1 / 91.1   |
| Lightning staff    | 19.0 / 34.0 → 21.2 / 52.3  | 48.7 / 102.8 → 48.8 / 107.8 | 11.9 / 31.2 → 12.0 / 31.2 | 3.2 / 9.2 → 3.1 / 9.1     | 27.2 / 55.4 → 36.9 / 93.4   |
| Tarot deck         | 22.6 / 40.7 → 24.8 / 38.5  | 56.0 / 116.7 → 56.4 / 123.6 | 10.7 / 28.5 → 10.8 / 28.6 | 3.5 / 10.1 → 3.4 / 8.5    | 31.8 / 63.9 → 43.0 / 103.6  |
| Ballast Gun        | 34.7 / 63.5 → 47.4 / 76.9  | 80.6 / 158.4 → 90.5 / 182.5 | 21.6 / 57.1 → 21.7 / 49.6 | 10.9 / 31.9 → 10.8 / 27.9 | 50.7 / 108.7 → 69.4 / 148.3 |
| Bare hands         | 9.2 / 16.7 → 10.1 / 30.6   | 22.7 / 47.6 → 22.8 / 54.0   | 5.3 / 14.0 → 5.3 / 14.0   | 2.1 / 6.0 → 2.0 / 6.0     | 13.1 / 26.7 → 17.1 / 44.8   |

A combo of Ribbon Lash ties four ribbons instead of two, so all six are out after 2.7 s with a needle instead of 5.0 s, and Heartstrings pulls them home in 1.7 s instead of 2.0 s. That is why a whole fight deals more
than its skills do alone. Before, the tip of Ribbon Lash dealt double from 3.1 m on, which these numbers don't show.

## Which skills

Agreed with the user on 2026-12-28. Every class has a builder, a spender and one more that use the weapon (the user's rule). They are skills that exist already, so the kits stay equal, and the other half of each kit needs no weapon.

| Class     | Builder       | Spender         | Offense          |
| --------- | ------------- | --------------- | ---------------- |
| Warden    | Aerial Slam   | Guardian's Fury | Natural Nuisance |
| Hexdealer | Fabulous Draw | 52 Pickup       | Judgement        |
| Dancer    | Ribbon Lash   | Heartstrings    | Pirouette        |

- **Aerial Slam:** light, light, heavy. Built. Light swings nudge, light shots also hit those right next to whoever they meet, and heavy attacks throw everyone up.
- **Guardian's Fury:** heavy, on and on, each with more Area of Effect than the last (the user, 2026-12-28). Built. Attack damage makes it stronger, and spell power makes it grow faster. It has 70% less knockback (the user), or the
  spear would push everyone out of it. Two weapons deal twice what one does, as both strike every time, so its damage is set between the two. Before, it had a slash and a fan of thorns of its own.
- **Natural Nuisance:** a single heavy attack. Built. The roots burst out in waves from where it lands, also if it hits nobody, and without a warning, as the attack is one. With two weapons, they come once. A blow lands
  as far ahead as it reaches, where they could be sent up to 9 m away before, and a shot still gets that far.
- **Fabulous Draw:** light, light, heavy, with the next card in the attack. A heavy hit also sets the card off.
- **52 Pickup:** light, for as long as there are cards. Built. Each attack spends one, which goes off once, at the first enemy hit, however many shots there are. Death and The Moon count for everyone whom the
  attack hits. If anyone dies of it, the card falls to the ground, one for each attack.
- **Judgement:** a single heavy attack. Built. The first enemy it hits is Judged, or the one closest to the cursor of several at once. Before, it always hit whoever was closest to the cursor. So a single shot
  may miss by 1.2 m, and if it hits nobody, 75% of the cooldown comes back (`backOnMiss`). Someone who walks around her at 3 or 5 m/s, 2.2 to 6 m away, was hit every time, with every weapon.
- **Ribbon Lash:** light, light, heavy. Built. The ribbon is tied to the weapon. A light hit ties one and a heavy hit two, once for each attack, however many it hits (the lead developer): first to enemies without
  one, and of those to the furthest. The ribbon of a light shot also cuts others right next to whoever it hits, for half.
- **Heartstrings:** light, on and on. Built. Each attack pulls a ribbon home, also if it hits nobody, and most of the damage is the ribbon's. Its shots cut those beside whoever they hit too, or Ribbon Lash with two
  weapons would deal more to a group. It is the spender rather than Fan Dance, as it lives off attack damage like Ribbon Lash. Chassé and Fan Dance stay the pair for spell power.
- **Pirouette:** light attacks in all directions while she spins, with one weapon at a time. Built.

## The order

1. Light and heavy attacks for the weapons that exist, and Fabulous Draw with them, on a branch, to play with a deck, a gun and a sword. Built, and waits for the user.
2. Aerial Slam. Built, and waits for the user. It plays as before with one weapon.
3. The rest of the skills above. All are built, and wait for the user.
4. A shotgun, as a base weapon of the higher bases, from level 8 on (the user), and an assault rifle later. The shotgun is built, as the Ballast Gun, and waits for the user. No skill had to change for it, which was the test of the whole idea. What its tooltip says is
   `WeaponDef.pellets`, which its attacks go by. Pellets that reach an enemy at the same moment land as one hit, with one number.

## Open

- **Guardian's Fury hardly grows with a needle or a deck,** as Area of Effect does nothing for a needle that flies in a line, and has cards only fly further.
- **A rapier hits one enemy at a time with Aerial Slam now,** as its heavy attack is a lunge and no slam. Against three side by side it deals half as much as before, and throws up fewer.
- **A deck hits one enemy at a time now,** as it throws cards. Before, Fabulous Draw hit everyone around her with any weapon. Against three enemies it deals half as much, measured on 2026-12-28.
- **52 Pickup with two pistols against several enemies** deals less than Fabulous Draw, 37.5 to 48.1 against three, as only heavy shots burst. It was so before as well.
- **52 Pickup with the Ballast Gun** deals three times as much right in front of her as with a deck, as every pellet hits. At 5 m it is the same.
- **Ribbons go out twice as fast.** If that feels rushed, one of the light attacks could tie none, or the heavy one only one.
- **What the new heavy attacks did to skills,** for later:
  - **Aerial Slam** no longer slams but with a maul. A sword and a spear reach less far, and a spear pushes those in the air 2 m away instead of 0.4. With a rapier, whoever is thrown up ends up behind her.
  - **Natural Nuisance** bursts out where the attack ends: 3.3 m ahead with a sword and 4.1 with a spear instead of 2.5, and 5.5 with a rapier. Nothing shows that something hit the ground there.
  - **Fabulous Draw, Ribbon Lash and Judgement** dash with a rapier too. The card then goes off behind her, and Judgement has become a way to get about.
- **Fabulous Draw** was to get more reach and more damage than Pick a Card (TASK-182). As a weapon skill it has the reach of the weapon, so only the damage is left to decide.
