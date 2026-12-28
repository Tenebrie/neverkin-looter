# Weapon skills

How a skill adopts what the weapon does. The idea is the user's, 2026-12-28: a weapon defines the pattern of its attacks, and a weapon skill takes that and
changes it, so that a shotgun or an assault rifle works with every one of them. The details are the lead developer's, and only decided where it says so. Nothing is
built yet. `weaponsAndClasses.md` has the rest about weapons.

## Agreed

- **A weapon says what its light and its heavy attack are** (the user). A skill never knows which weapon it is used with.
- **A weapon skill is a combo of those** (the user), such as light, light, heavy, with what it adds to them.
- **More than one shot is an implicit** (the user), such as "Shoots 6 pellets, each deals 75% less damage". So the weapon says itself what it trades.
- **Every class has three:** a builder, a spender and one more.
- **With two weapons, a heavy attack uses both at once** (the user), such as two overhead slams side by side, or two sweeps in opposite directions. Light ones take turns, as today.

## What a weapon says

| Weapon        | Light                                | Heavy                              |
| ------------- | ------------------------------------ | ---------------------------------- |
| Spear         | a thrust, far and narrow             | a slam on the ground ahead         |
| Sword         | a swing, near and wide               | an overhead cut that lands ahead   |
| Rapier        | a quick thrust                       | a lunge, which takes one along     |
| Maul          | a slow, wide swing                   | a slam, larger than any other      |
| Handgun       | a shot                               | a charged shot, which bursts       |
| Shotgun       | 6 pellets in a cone                  | both barrels: twice as many, wider |
| Assault rifle | 3 shots, one after another           | a long burst that sweeps           |
| Staff         | a bolt                               | a ball that bursts                 |
| Tarot deck    | a thrown card                        | a fan of three                     |
| Needle        | a stab, or a throw at whoever is far | a throw through everyone in a line |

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

From questions of the user, 2026-12-28. Theirs are the wish to replace the 30%, and that each weapon attacks with its own element. The rest is the lead developer's
suggestion, not agreed.

**The rule: each hand is itself.** Whatever a weapon is by its base counts when that weapon attacks, and only then: its damage, its spell power, its speed and its
element. What one is oneself counts always: the class, clothes, and points such as Might, from wherever they come.

- **Spell power works as weapon damage does.** Today that of both weapons counts for every attack, and damage only for the hand whose turn it is. It does no harm yet, as only needles
  give spell power in one hand, and only 2. The first wand for one hand would make two of them twice as good as one.
- **What uses no weapon,** such as Judgement, takes the average of both hands. So two of the same are worth as much as one there.
- **Each weapon attacks with its element,** and with the alignment that it rolled itself. That of gloves and a hat goes for both hands. So 30% on a weapon, 30% on gloves and 40% on a hat are 100%
  in either hand, however many weapons there are. The character sheet shows one alignment for each hand if they differ.
- **The 30% more attack speed goes** (`TWO_WEAPONS_SPEED`). Instead of a number, two weapons are worth it by what they do: a heavy attack uses both, in full, and there are the affixes of two.
  Each attack takes as long as its own weapon needs, instead of the average.

What that comes to: with light, light, heavy, two weapons deal 1 + 1 + 3.6 in the time in which one deals 1 + 1 + 1.8, which is 47% more. A skill with only light attacks gets nothing. If half the time goes into
each and the spender deals twice as much, it is about 16% more, next to 30% today. To be measured, and only together with heavy attacks, as two weapons would just be worse before.

## Which skills

Kits have two skills in most categories. So these change skills that are there, rather than adding more. Several come very close already.

| Class     | Builder                          | Spender                           | Offense   |
| --------- | -------------------------------- | --------------------------------- | --------- |
| Warden    | Aerial Slam: light, light, heavy | Guardian's Fury: light, on and on | open      |
| Hexdealer | Fabulous Draw                    | 52 Pickup                         | open      |
| Dancer    | Ribbon Lash: light, light, heavy | Fan Dance                         | Pirouette |

- **Fabulous Draw:** light, light, heavy. The next card is in the attack, so a sword swings it and a gun shoots it. Hitting someone draws it, and a heavy hit sets it off at once as well.
- **52 Pickup:** light, for as long as there are cards. Each attack spends one, which goes off where it hits. A rifle sends one card with each burst, and not one with each shot.
- **Hexdealer's offense:** a single heavy attack with The Fool's luck in it: it deals between nothing and three times as much, and one that kills gives back its cooldown.
- **Ribbon Lash:** what it does today, every third one wider with two ribbons, but with the weapon. The ribbon hangs on the blade, or flies with the bullet.
- **Fan Dance:** a heavy attack, wider for each ribbon that she wears.
- **Pirouette:** light attacks in all directions while she spins. With a rifle that is as silly as it sounds.
- **Warden's offense:** she rears up, and her next three attacks are heavy ones.

## The order

1. Light and heavy attacks for the weapons that exist, and Fabulous Draw with them, on a branch, to play with a deck, a gun and a sword.
2. 52 Pickup, and then the Dancer.
3. A shotgun and an assault rifle, which should need no change to any skill. That is the test of the whole idea.
4. Aerial Slam and Guardian's Fury last, and only if they play as they do today. Seven files would become two.

## Open

- **Fabulous Draw** was to get more reach and more damage than Pick a Card (TASK-182). As a weapon skill it has the reach of the weapon, so only the damage is left to decide.
