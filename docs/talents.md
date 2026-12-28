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

Decided by the user (2026-12-27):

- **Ancestry talents are big keystones, one every fifth level:** the first at level 5, the second at level 10. "The effects are stupid to compensate!"
- **Class talents come at every other level from 6 on:** 6, 7, 8 and 9, then 11 to 14, and so on. They are "less stupid, but more plentiful", and their tree
  looks different.
- **One of several is enough to go on.** Where three talents lead to the next, any of them opens it.

What follows from it:

- **At level 10 one has two ancestry talents and four class talents.** The whole of Indomitable Human Spirit takes two, and the shortest way down Simplicity
  takes four, so its end waits for level 20.
- **The first talent of every branch has to change how one plays by itself,** as for five levels it is the only one.
- **Levels 2, 3, 4, 6 and 8 open skills** (since 2026-12-28, 2 to 5 before), so skills and the first talents come in turns. Level 5 has only the first
  keystone.

Suggested by the lead developer, not agreed:

- Taking talents back is free, in town.
- Where a branch ends in several talents, one can have only one of them.
- The painting in the background is only the mood, and the game draws the links, so that a tree can change without a new picture.

## Ancestry

What you are, whatever you do. These work with every class, so they never name a skill.

### Human

The user's two branches, as above. A third could be **Borrowed Tricks,** suggested by the lead developer: learn one Utility skill of another class → one Support
skill, or one Offense skill → their Stampede, Curtain Call or The World.

### Dryad

Suggested by the lead developer.

- **Deep Roots:** you always count as stationary → **any of:** your Thorns also hit everyone within 4 m; whoever hits you in melee is Immobilized; you can't be
  moved by anyone → your Thorns can be Critical Hits → **one of:** your attacks deal your Thorns too; allies have your Thorns.
- **Overgrowth:** everyone you kill turns into a bush of thorns → **any of:** bushes spread every Condition around them; bushes heal allies who walk through → bushes
  grow as large as whoever died → **one of:** they all burst when a rare or a boss dies; they walk.

"Always stationary" switches on every affix that says so, which is the kind of question that `buildDesign.md` wants players to ask.

### The bird people

- **Talonts,** the user's, less its first step, which the Talons do by themselves: 1 unique prefix and 1 unique suffix on your Talons → **one of:** 30 Attack Damage; 60 Spell
  Power; 20 and 40 → affixes on your Talons are 100% stronger → 2 more unique prefixes and suffixes.
- **Thermals,** suggested by the lead developer: your Movement skill takes you into the air for 2 s, where nothing on the ground hits you → **any of:** landing throws everyone
  close by up; what you do from the air is always a Critical Hit → a kill in the air keeps you there → **one of:** an ally flies with you; you never have to land in a
  fight, but armor does nothing for you.

**What are they called?** Ideas, all from old stories:

- **Sirin,** a bird with a woman's voice from Slavic tales, whose song makes people forget. It goes with a dryad from Poland.
- **Halcyon,** the bird that calms the sea to nest on it. It goes with the drowned harbour, and sounds kind.
- **Alkonost,** the Sirin's sister, who sings of joy.

I would take Sirin: short, easy to say, and few games use it.

## Class

What you do, and so these name skills. **The shape of this tree is open.** The tables are from before the user's decisions, and are now only a store of ideas:
the fifth steps are probably too much for a class talent.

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

- **A painting for each ancestry** as the background, dark and quiet where the talents are. The first drafts are in
  `logs/concepts/2026-12-27_21-33-58-scenes`, only on the Mac.
- **The links are drawn by the game** in the material of the ancestry: strings of lamps for humans, roots for dryads, quills for the birds. They light up once taken.
- **A talent says what it does in its tooltip,** in the same words as skills. Hovering one shows which of your skills it changes on the bar.

## What it needs in code

- Most steps are a change to a skill, a buff, or a reaction to an event. Affixes already do all three, so a talent can be defined as they
  are, without a slot or a roll. That keeps items and talents on one path.
- A few need rules of their own: always stationary, two riders, another class's skill, ribbons between enemies.
- Saves keep which steps are taken, by name, for each character.

## Open questions

1. What does the class tree look like?
2. Two players who save each other: a hit should move only once.
3. How much of the sheet in `balance.md` do keystones break, and at which level? Measured with the number workshop once some exist.
