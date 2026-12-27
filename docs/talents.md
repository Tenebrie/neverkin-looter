# Talents

A proposal by the lead developer (2026-12-27) for MVP-4, TASK-166. The user has not settled any of it yet, except for what is under
"From the user". Numbers are first guesses.

## From the user

- **Two trees: one for the class, one for the ancestry,** which is the body: human, dryad, and the bird people.
- **Simplicity, Indomitable Human Spirit** and **Talonts** are sketches, in full in TASK-166. Below they are what the ancestry trees begin with.
- **Branches are small trees rather than lines** (2026-12-27, "maybe not"). Each ancestry has three main branches with an idea each, or at least two for
  now. The sketch for humans, from the top:
  - **Simplicity:** chest affixes → helmet, legs and boots side by side → all three lead to weapon affixes → attack damage or spell damage.
  - **Indomitable Human Spirit:** surviving a single hit → not dying, or an ally not dying.
- Talents change mechanics, and items exploit them, see `buildDesign.md`.
- The background of the menu may be a painting.

## How it works

**Outdated by the user's sketch above:** the tables below still have five steps in a row for each path, and wait for the shape to be settled. Suggested by the
lead developer for it: one of several steps is enough to go on, branches may differ in size, and the painting is only the mood, while the game draws
the links, so that a tree can change without a new picture.

- **Each tree has three paths, each with five steps.** A step needs the one before it. The fifth is what a build is named after.
- **Five points for each tree by level 10,** which never compete with each other. Ancestry at levels 2, 4, 6, 8 and 10. Class at 3, 5, 7, 9 and 10. Every
  level then gives a point, and the last one gives both.
- **So one can finish one path, or go some way along two.** 5 + 0, 4 + 1 and 3 + 2 all have to be worth it.
- **Taking points back is free,** in town. Trying things is the game.
- **Some steps are a choice of two or three,** which can be changed as freely.
- **No step is only a number.** It adds, removes or changes something one can see. The user's sketches with plain power, such as Sharp
  Claws, are the exception, as part of a path about an item.

## Ancestry

What you are, whatever you do. These work with every class, so they never name a skill.

### Human

| Step | Simplicity                                                                     | Indomitable Human Spirit                                                                                               | Borrowed Tricks                                                                 |
| ---- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 1    | Affixes on your chest are 100% stronger                                        | Killing blows Daze whoever is close by                                                                                 | Your Utility skill comes back 30% sooner                                        |
| 2    | The same for helmet, legs and boots                                            | Healing works 50% better on you while on low health                                                                    | After a Movement skill, your next Basic counts as an Opening Strike             |
| 3    | Affixes on your weapons are 50% stronger                                       | With over 20% health, a hit that would kill you leaves you at 1 health and Immune for 1 s                              | Allies who stand close to you gain what your belt gives you                     |
| 4    | Your weapon's attack damage +50%, or its spell damage +200%                    | The same for allies close by, once each per rift                                                                       | Conditions you get last half as long, and the enemy who gave them gets them too |
| 5    | Commons and magic items count as if every free affix place gave 5% More damage | **One of:** don't die, and be Immune for 3 s, once per boss. Or: take all the damage of an ally who would die, for 3 s | **Learn one Utility skill of another class**                                    |

Simplicity's fifth step is for the fun of beating a boss in grey boots. The third path is what humans are good at: learning from others.

### Dryad

| Step | Deep Roots                                                       | Overgrowth                                                               | The Herd                                                                 |
| ---- | ---------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| 1    | While stationary, you can't be Knocked Back or Pulled            | Enemies you kill leave a sprout. Walking over it heals a little          | Allies can ride you in a fight without slowing you                       |
| 2    | While stationary, your Thorns are doubled                        | Allies pick up sprouts too                                               | You and your rider share healing                                         |
| 3    | After 2 s stationary, roots Immobilize whoever hits you in melee | A sprout left alone for 5 s becomes a bush of thorns                     | Running at full speed Knocks small enemies aside                         |
| 4    | Moving keeps all of this for 2 s                                 | Bushes spread whatever Condition is on whoever touches them              | Your rider's hits count as yours for your resource, and yours for theirs |
| 5    | **You count as stationary, always**                              | **Bushes explode when a boss or a rare dies, and all of them grow back** | **You can carry two**                                                    |

"Always stationary" also switches on every affix that says so, which is the kind of question that `buildDesign.md` wants players to ask. The Herd
needs friends, and does nothing alone, so its first and third step may have to give something to everyone.

### The bird people

| Step | Talonts                                                        | Thermals                                                    | Magpie Eyes                                                        |
| ---- | -------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------ |
| 1    | You may put 1 unique prefix and 1 unique suffix on your Talons | Your dodge carries you over anything, and over enemies      | Enemies glint now and then. A hit on a glint is a Critical Hit     |
| 2    | **One of:** 30 attack damage, 60 spell power, or 20 and 40     | While in the air, nothing on the ground hits you            | A glint that is hit drops something shiny, for 5% Haste. It stacks |
| 3    | Affixes on your Talons are 100% stronger                       | Landing throws small enemies up                             | Shiny things fly to you from any distance                          |
| 4    | 1 more unique prefix and suffix                                | Enemies in the air take 20% More damage from you and allies | At 10 shiny things, your next Secondary is free                    |
| 5    | Another 2 of each                                              | **A dodge in the air is free, once per enemy below you**    | **Shiny things orbit you, and are thrown at whoever hits you**     |

Talonts is the user's, less its first step, which the Talons do by themselves. The amounts in step 2 are far too much for level 4: a whole
character has 10 attack damage at level 1 and about 19 at level 10.

**What are they called?** Ideas, all from old stories:

- **Sirin,** a bird with a woman's voice from Slavic tales, whose song makes people forget. It goes with a dryad from Poland.
- **Halcyon,** the bird that calms the sea to nest on it. It goes with the drowned harbour, and sounds kind.
- **Alkonost,** the Sirin's sister, who sings of joy.

I would take Sirin: short, easy to say, and few games use it.

## Class

What you do, and so these name skills. Each path is another way to play the same kit.

### Warden

| Step | Pincushion                                                       | Bodyguard                                                  | Landslide                                                          |
| ---- | ---------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------ |
| 1    | Pinning Spear pins one enemy more, behind the first              | Sapflow also jumps to the ally with the least health       | Airborne enemies who land hurt others there                        |
| 2    | Impaled enemies drip sap for anyone who hits them                | While Nature Reserve stands, allies in it have your Thorns | Hind Kick throws enemies into each other, and both are Stunned     |
| 3    | Hoofboxing drives in every spear in reach, not only those of one | Damage an ally takes in your Reserve fills your sap        | Stampede no longer ends at walls. It turns around                  |
| 4    | Spears stay in the ground where someone dies, and can be kicked  | Nature Reserve moves with you                              | The third Aerial Slam also throws up those who already are, higher |
| 5    | **Natural Nuisance grows a spear out of every root**             | **Your Reserve has no end while an ally is in it**         | **Whoever is thrown up a third time doesn't come down for 3 s**    |

### Dancer

| Step | Tangled                                             | Prima Ballerina                                                           | Pas de Trois                                                           |
| ---- | --------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1    | Tied enemies who move apart pull each other back    | The third lash comes on the second, if you moved in between               | Your dance partner's hits cut with your ribbon too                     |
| 2    | A Condition on one Stitched enemy gets to the other | Chassé ties a ribbon with every step                                      | You can dance with an ally and with the suit                           |
| 3    | You have two ribbons more                           | Pirouette keeps spinning for as long as ribbons come home                 | Costume Change dresses allies as well: a Barrier for each ribbon       |
| 4    | Heartstrings Pulls everyone tied into one heap      | Glissade can be used once more for each ribbon you wear                   | In Step allies share your Haste                                        |
| 5    | **Ribbons tie enemies to each other, all of them**  | **Curtain Call no longer ends the dance: your ribbons come home at once** | **Every ribbon that is out has a suit at its end, and they all dance** |

### Hexdealer

| Step | House Always Wins                                            | Card Counter                                   | The Major Arcana                                               |
| ---- | ------------------------------------------------------------ | ---------------------------------------------- | -------------------------------------------------------------- |
| 1    | House of Cards starts by itself with a full hand             | You see your next two cards                    | Each card carries an element of its own: fire, cold, lightning |
| 2    | Cards that jump come back if they hit                        | Three of a kind: the third does twice as much  | Two elements on one enemy mix, and burst                       |
| 3    | Allies close by are covered by your cards too                | The Spread's layout grows by one card for free | A new card: **The Star,** which heals allies it lands on       |
| 4    | Cards take away 1% more for each that has jumped             | Stack the Deck also draws one                  | The Fool's picture plays a card each second                    |
| 5    | **The house can't fall: it stands until your hand is empty** | **A Spread with a full hand is dealt twice**   | **Judgement judges everyone it can see**                       |

The first step of the Major Arcana is the user's idea of 2026-12-27, cards that each carry an element, see TASK-172.

## The menu

- **Two tall paintings side by side,** ancestry on the left and class on the right. The painting _is_ the tree: three branches, ribbons or trails
  of cards lead upwards, and the steps sit on them.
- **Dark and quiet where the steps are,** with the light at the top, where the fifth steps are. A path that is taken lights up in the
  painting, from the bottom to where one is.
- **No lines or boxes drawn on top** beyond the round steps themselves, as the painting leads the eye.
- **A step says what it does in its tooltip,** in the same words as skills. Hovering one shows which of your skills it changes on the bar.

## What it needs in code

- Most steps are a change to a skill, a buff, or a reaction to an event. Affixes already do all three, so a talent can be defined as they
  are, without a slot or a roll. That keeps items and talents on one path.
- A few need rules of their own: always stationary, two riders, another class's skill, ribbons between enemies.
- Saves keep which steps are taken, by name, for each character.

## Open questions

1. Are three paths with five steps the right size, or should there be fewer and bigger ones?
2. Do ancestry talents of a body that needs friends have to do something alone?
3. Two players who save each other: a hit should move only once.
4. Do levels above 10 bring more points, or only better gear?
