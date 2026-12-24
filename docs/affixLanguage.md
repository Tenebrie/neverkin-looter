# The language of affixes

**A draft:** the user is still finding these words. They are what the user's own rewordings of
2026-12-24 have in common, for writing the next affix the same way.

## Lines

- **One plain sentence without a full stop,** from the wearer's side: "Restore 8 health after landing a killing
  blow". Several effects are several lines.
- **It starts with what it does,** as a verb: Gain, Deal, Restore, Grant. Grant is for others, and gain for
  oneself. A stat that always counts is only the stat: "+20% movement speed".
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

## Words

One word for each thing, explained in the glossary and marked in the text.

| Word             | Instead of                                                        |
| ---------------- | ----------------------------------------------------------------- |
| health           | life. Life is the alignment that heals                            |
| killing blow     | kill, on kill. Assists count                                      |
| in your presence | within 8 m                                                        |
| low health       | below 30% or 50% health                                           |
| recently         | in the last 4 s                                                   |
| hit in melee     | Revenge (Melee), when a monster hits you up close                 |
| Swashbuckling    | single-wielding, for the state. Items are still tagged with that  |
| Affix Power      | affixes are X% stronger                                           |
| another player   | friend, ally. Allies are you and every other player               |
| in a group       | while another player is in your presence                          |
| Healing Power    | increased healing                                                 |
| Fire modifiers   | affixes that ask for a fire item. The same for every type and tag |
| more             | a multiplier. Anything that only adds up is a plain "+15% damage" |

**The more often a mechanic is used, the shorter its name** (the user, 2026-12-24). What is rarely mentioned may
have a long, official name that says exactly what it does. The user's example: the stat Natural Health
Recovery was once called Regeneration, which is now the status that Life leaves. Natural Resistance Recovery goes
by the same pattern. Where there is little room, they are Health Recovery and Resistance Recovery.

## Names

A prefix is one word for how someone is or acts: Daring, Puffing, Steadfast. A suffix is "of" and a thing
or a habit: of the Harvest, of Rapid Slashes. In the code, the id is the name: `daring`, `ofRapidSlashes`.
