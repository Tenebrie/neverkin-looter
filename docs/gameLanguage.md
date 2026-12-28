# The language of the game

How texts for players are written: affixes, skills, explanations and the changelog. A starting point that the user goes on refining. It comes from
the user's own rewordings, and from comparing how other games of the genre write. The `proofreader` agent checks texts against it.

## Affixes

- **One plain sentence without a full stop,** from the wearer's side: "Restore 8 health after landing a killing
  blow". Several effects are several lines.
- **It starts with what it does,** as a verb: Gain, Deal, Restore, Grant. Grant is for others, and gain for
  oneself. A stat that always counts is only the stat: "+20% move speed".
- **When comes after what:** "Gain +9 armor for 3 s, up to 3 times, after being hit in melee". No label in front,
  such as "Revenge:". The exception is Swashbuckling, which starts its line: "Swashbuckling: ...".
- **After** something that happens, **while** something holds, **against** some enemies, **for each** of what is
  counted.

## Explanations

What the glossary and the descriptions of buffs say when someone points at a keyword.

- **They may be sentences of their own,** with full stops if there are several, and up to three or four short ones. A single one has no full stop.
- **The first says what it does,** and the rest what changes a decision. Never explain a word with itself.
- **Several of a kind read alike,** such as the shields: what it takes, what that costs it, and how it comes back.
- **Numbers come from the code,** never typed again into the text.
- **What a power gives is a share with its icon,** `[[130%|Attack Damage]]`, rather than "of a plain hit's damage".

## Numbers

- **Flat values rather than percentages,** where they have to grow into the endgame: "+18 precision".
- **What adds to a stat has a plus,** "Gain +18 precision", also in the middle of a sentence. What happens once
  has none: "Restore 8 health".
- **Leave out what isn't needed to play,** such as short cooldowns, distances and safety limits. They go into
  `AffixDef.details`, which shows with the names of affixes, or into the explanation of a word.

## Keywords

What the game explains when someone points at it. One keyword for each thing, defined in `src/content/glossary.ts` or where the thing itself is, and marked in
the text.

| Keyword           | Instead of                                                                |
| ----------------- | ------------------------------------------------------------------------- |
| health            | life. Life is the alignment that heals                                    |
| killing blow      | kill, on kill. It is longer on purpose, as it explains that assists count |
| in your presence  | within 8 m                                                                |
| low health        | below 35% health                                                          |
| recently          | in the last 4 s                                                           |
| hit in melee      | Revenge (Melee), when a monster hits you up close                         |
| Swashbuckling     | single-wielding, for the state. Items are still tagged with that          |
| Affix Power       | affixes are X% stronger                                                   |
| another player    | friend, ally. Allies are you and every other player                       |
| in a group        | while another player is in your presence                                  |
| Healing Power     | increased healing                                                         |
| Fire modifiers    | affixes that ask for a fire item. The same for every type and tag         |
| more              | a multiplier. Anything that only adds up is a plain "+15% damage"         |
| Dual-Wielding     | two weapons, a weapon in each hand                                        |
| Weapon Skill      | a skill that uses the light and heavy attacks of your weapon              |
| Light Attack      | a light one, a normal attack. "A heavy one" is Heavy Attack               |
| Tree Sap          | sap                                                                       |
| tier              | T1 is the best one. Never higher or lower: better and worse               |
| Barrier Retention | barrier fades more slowly and settles higher                              |
| evade             | dodge, for a hit that evasion charges take away                           |

**The more often a mechanic is used, the shorter its name.** What is rarely mentioned may have a long, official name that says exactly what it does.
The user's example: the stat Natural Health Recovery was once called Regeneration, which is now the status that Life leaves. Natural Resistance Recovery goes
by the same pattern. Where there is little room, they are Health Recovery and Resistance Recovery.

### Status, buildup and condition

Three words for what is on someone, never one for another:

- **Status:** what a damage type leaves: Bleeding, Dazed, Burning, Chilled, Frozen, Shocked, Poisoned and Regeneration. The game counts Static Buildup as one as well,
  see [Open](#open).
- **Buildup:** the bar that fills up first and then becomes a status. Some have names of their own: Cuts for Bleeding, Heat for Burning, Toxin for Poisoned. Chilled is
  a buildup and a status at once, as it slows until it freezes. A buildup **fills**, is **full**, and **drains**.
- **Condition:** everything that hampers or harms someone: every harmful status, and also Slowed, Withered, Pinned, Immobilized, Impaled, Stitched, Stunned and Airborne.

### Slots

One name each, in the order of a body: **hat, chest, belt, gloves, legs, barding, boots, hooves.** With a capital where they are labels. Never head, helmet, waist, hands,
feet or back.

## Phrasing

Plain words that always mean the same. The game doesn't explain them, so they have to be used alike everywhere.

| Phrase                       | For                                                                   | Never for           |
| ---------------------------- | --------------------------------------------------------------------- | ------------------- |
| while                        | as long as something holds                                            | moments             |
| after                        | something happened                                                    | states              |
| hit                          | direct damage                                                         | burning, bleeding   |
| gain, lose, restore, spend   | a buff, taken away, health, a cost                                    | each other          |
| dodge                        | what the player presses                                               | evasion             |
| takes off                    | what armor, evasion and resistance do to a hit. Barrier takes the hit | reduces, holds      |
| wears down, refills          | resistance and Composure                                              | barrier             |
| generated, fades, settles at | barrier                                                               | resistance          |
| use, regain                  | evasion charges: a hit uses them, and you regain them                 | barrier, resistance |
| fills, full, drains          | buildups                                                              | barrier             |
| leave                        | giving someone a status or condition: "leaves them Withered"          | "they are Withered" |
| stacks                       | what adds up with itself                                              | buildups            |
| attack, hit                  | an attack is one use of a weapon, a hit is one enemy hit by it        | swing               |
| another                      | an amount on top: "another 5 damage"                                  | more, a multiplier  |

**Barrier is an amount,** as health is: "12 barrier", "your barrier", and never "a barrier" or "barriers". How much a resistance "holds" is never said, only how fast it wears
down.

## Changelog

For `CHANGELOG.md`:

- **The thing first,** in the words of its tooltip: "**Judgement:** Now also restores 75% of the cooldown if it hits no enemies". Its name is bold.
- **One change in a line,** about 7 to 20 words. Reasons and jokes stay out. A `Try:` may be fun.
- **"Now" for new behaviour, "now also" for what comes on top, "no longer" for what ended.** What replaced it is a line of its own.
- **Old and new numbers:** "reduced by 52%", "now 5 (previously 2)".
- **The same change to many things is one line** with their names in alphabetical order.
- **Groups:** features, balance, content, each class with its own changes, and then the rest.
- **New affixes** say what they roll and where: "Padded: +10–15% Physical Resistance (hat, chest)".

## Names

A prefix is one word for how someone is or acts: Daring, Puffing, Steadfast. A suffix is "of" and a thing
or a habit: of the Harvest, of Rapid Slashes. In the code, the id is the name: `daring`, `ofRapidSlashes`.

## Open

For the user to decide:

- **Static Buildup** is a buildup by its name, and counts as a status for affixes such as Cruel. Either Shocked alone is the status, or the text says both.
- **Intensity and Buildup** use different forms: Bleed Intensity and Bleeding Buildup, Poison Intensity and Poisoned Buildup.
