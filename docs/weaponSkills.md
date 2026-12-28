# Weapon skills

How a skill adopts what the weapon does. The idea is the user's, 2026-12-28: a weapon defines the pattern of its attacks, and a weapon skill takes that and
changes it, so that a shotgun or an assault rifle works with every one of them. The details are the lead developer's, and only decided where it says so.
Fabulous Draw is built this way on the branch `weapon-skills`: `src/content/attacks/weaponAttacks.ts` has the attacks, and `defineWeaponSkill.ts` makes a skill of them. `weaponsAndClasses.md` has the rest about weapons.

## Agreed

- **A weapon says what its light and its heavy attack are** (the user). A skill never knows which weapon it is used with.
- **A weapon skill is a combo of those** (the user), such as light, light, heavy, with what it adds to them.
- **More than one shot is an implicit** (the user), such as "Shoots 6 pellets, each deals 75% less damage". So the weapon says itself what it trades.
- **Every class has three:** a builder, a spender and one more.
- **With two weapons, a heavy attack uses both at once** (the user), such as two overhead slams side by side, or two sweeps in opposite directions. Light ones take turns.

## What a weapon says

| Weapon        | Light                      | Heavy                              |
| ------------- | -------------------------- | ---------------------------------- |
| Spear         | a thrust, far and narrow   | a slam on the ground ahead         |
| Sword         | a swing, near and wide     | an overhead cut that lands ahead   |
| Rapier        | a quick thrust             | a lunge at everyone in a long line |
| Maul          | a slow, wide swing         | a slam, larger than any other      |
| Handgun       | a shot                     | a charged shot, which bursts       |
| Shotgun       | 6 pellets in a cone        | both barrels: twice as many, wider |
| Assault rifle | 3 shots, one after another | a long burst that sweeps           |
| Staff         | a bolt                     | a ball that bursts                 |
| Tarot deck    | a thrown card              | a fan of three                     |
| Needle        | a throw                    | a throw through everyone in a line |

Each is one of a few shapes, with its numbers: an area ahead, a spot ahead, or shots with a count, a spread and whether they pierce. The weapon also brings how it
moves, sounds and looks, and the words with which a tooltip begins, such as "Swing at" or "Shoot at".

**A heavy attack takes 1.7 times as long and deals 1.8 times as much,** as the third strike of Aerial Slam does today. So a combo is worth about the same with any
weapon, and a weapon differs by its reach, its shape and its speed.

## What a skill says

- **Its combo:** `light, light, heavy`, only `light`, or `heavy, light, light`. It starts over after a moment without an attack.
- **How much each attack deals,** and what it is made of.
- **What happens to whoever is hit,** by a light attack, by a heavy one, or by both.
- **How it bends the attack:** wider, further, more shots, piercing, faster with each one in a row. Each shape knows what "wider" is for it.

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
- **For the skill, both are one attack.** `onHit` comes once for each enemy, and `isFirst` once in all, however many weapons and shots hit. An item that does something once for each swing does it once too.
- **A heavy attack with both takes no turn,** so each weapon gets as many light ones.
- **Each light attack takes as long as its own weapon needs,** and a heavy one with both the average of the two. There is no attack speed for having two any more.
- **Each weapon attacks with its element,** and with the alignment that it rolled itself (the user). That of gloves and a hat goes for both hands. So 30% on a weapon, 30% on gloves and 40% on a
  hat are 100% in either hand, however many weapons there are. This holds for every skill that goes by weapons, and what doesn't has the average of both hands. The character sheet shows one alignment for each hand if they differ (the user).
- **Spell power is a stat like any other,** and that of both weapons adds up (the user). A one-handed weapon gives at most half of what a two-handed one does, so two are never worth more than a
  staff. A test checks it.
- **Taking a weapon off in the middle** leaves the attack to the other one, unless it was the main hand's and the other is of another kind. Then it stops, and is due again.

Skills that aren't built from attacks yet, such as Aerial Slam, take turns at the average speed of both. So a second weapon like the first gives them nothing until they are.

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

So two of the same deal 41% more than one, a little less than the 47% of their attacks alone, as a card goes off once. With Aerial Slam, two cutlasses went from 21.7 to 16.7, as much as one.

## Which skills

Agreed with the user on 2026-12-28. Every class has a builder, a spender and one more that use the weapon (the user's rule). They are skills that exist already, so the kits stay equal, and the other half of each kit needs no weapon.

| Class     | Builder       | Spender         | Offense          |
| --------- | ------------- | --------------- | ---------------- |
| Warden    | Aerial Slam   | Guardian's Fury | Natural Nuisance |
| Hexdealer | Fabulous Draw | 52 Pickup       | Judgement        |
| Dancer    | Ribbon Lash   | Heartstrings    | Pirouette        |

- **Aerial Slam:** light, light, heavy. **Guardian's Fury:** light, on and on.
- **Natural Nuisance:** a single heavy attack. The roots burst out in waves from where it lands.
- **Fabulous Draw:** light, light, heavy, with the next card in the attack. A heavy hit also sets the card off.
- **52 Pickup:** light, for as long as there are cards. Each attack spends one, which goes off where it hits, however many shots there are.
- **Judgement:** a single heavy attack. The first one it hits is Judged. Today it always hits whoever is closest to the cursor, so watch whether having to hit is worth it.
- **Ribbon Lash:** light, light, heavy. The ribbon is tied to the weapon, and a heavy hit ties two.
- **Heartstrings:** light, on and on. Each attack pulls a ribbon home. It is the spender rather than Fan Dance, as it lives off attack damage like Ribbon Lash. Chassé and Fan Dance stay the pair for spell power.
- **Pirouette:** light attacks in all directions while she spins.

## The order

1. Light and heavy attacks for the weapons that exist, and Fabulous Draw with them, on a branch, to play with a deck, a gun and a sword. Built, and waits for the user.
2. The rest of the skills above, the Hexdealer's first and then the Dancer's.
3. A shotgun, as a base weapon from level 6 on (the user), and an assault rifle later. They should need no change to any skill. That is the test of the whole idea.
   The shotgun is built on the branch `shotgun`, as the Ballast Gun, and waits for the user. No skill changed. What its tooltip says is `WeaponDef.pellets`, which its
   attacks go by. Pellets that reach an enemy at the same moment land as one hit, with one number.
4. Aerial Slam and Guardian's Fury last, and only if they play as they do today. Seven files would become two.

## Open

- **A deck hits one enemy at a time now,** as it throws cards. Before, Fabulous Draw hit everyone around her with any weapon. Against three enemies it deals half as much, measured on 2026-12-28.
- **A lunge that moves her** went through whoever she hit, as only light monsters can be pushed along. For now only her body lunges.
- **Fabulous Draw** was to get more reach and more damage than Pick a Card (TASK-182). As a weapon skill it has the reach of the weapon, so only the damage is left to decide.
