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

## Numbers

- **Flat values rather than percentages,** where they have to grow into the endgame: "+18 precision".
- **What adds to a stat has a plus,** "Gain +18 precision", also in the middle of a sentence. What happens once
  has none: "Restore 8 health".
- **Leave out what isn't needed to play,** such as short cooldowns, distances and safety limits. They go into
  `AffixDef.details`, which shows with the names of affixes, or into the explanation of a word.

## Keywords

What the game explains when someone points at it. One keyword for each thing, defined in `src/content/glossary.ts` or where the thing itself is, and marked in
the text.

| Keyword          | Instead of                                                                |
| ---------------- | ------------------------------------------------------------------------- |
| health           | life. Life is the alignment that heals                                    |
| killing blow     | kill, on kill. It is longer on purpose, as it explains that assists count |
| in your presence | within 8 m                                                                |
| low health       | below 35% health                                                          |
| recently         | in the last 4 s                                                           |
| hit in melee     | Revenge (Melee), when a monster hits you up close                         |
| Swashbuckling    | single-wielding, for the state. Items are still tagged with that          |
| Affix Power      | affixes are X% stronger                                                   |
| another player   | friend, ally. Allies are you and every other player                       |
| in a group       | while another player is in your presence                                  |
| Healing Power    | increased healing                                                         |
| Fire modifiers   | affixes that ask for a fire item. The same for every type and tag         |
| more             | a multiplier. Anything that only adds up is a plain "+15% damage"         |
| dual-wielding    | two weapons, a weapon in each hand                                        |
| weapon skill     | a skill that uses the light and heavy attacks of the equipped weapon      |
| evade            | dodge, for a hit that evasion charges take away                           |

**The more often a mechanic is used, the shorter its name.** What is rarely mentioned may have a long, official name that says exactly what it does.
The user's example: the stat Natural Health Recovery was once called Regeneration, which is now the status that Life leaves. Natural Resistance Recovery goes
by the same pattern. Where there is little room, they are Health Recovery and Resistance Recovery.

## Phrasing

Plain words that always mean the same. The game doesn't explain them, so they have to be used alike everywhere.

| Phrase                     | For                                | Never for         |
| -------------------------- | ---------------------------------- | ----------------- |
| while                      | as long as something holds         | moments           |
| after                      | something happened                 | states            |
| hit                        | direct damage                      | burning, bleeding |
| gain, lose, restore, spend | a buff, taken away, health, a cost | each other        |
| dodge                      | what the player presses            | evasion           |
| wears down, refills        | resistance                         | barrier           |
| fades, settles at          | barrier                            | resistance        |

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
