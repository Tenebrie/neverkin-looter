# Moiré, the last dance

A class and a boss, from the user's wish for a moonlit dancer who fights with ribbons (2026-12-22).
The user's: the theme, the ribbons as attacks, and that she is fought as a boss to unlock her. The
rest is the lead developer's design, which the user left open. The class was built on 2026-12-23, and
the user accepted it in play. On 2026-12-27 it got a full set of skills like the other two, which
the user accepted as well. The boss isn't built.

Moiré is silk with a pattern like water, and the shimmer where two thin layers cross.

## The idea in one line

**Her dress is her armor and her weapon, and she can't have both at once.** She ties the fight
together with ribbons unwound from her skirt, then pulls.

## Who she is

The Bloom took in a ballroom on the night of its last gala, and has replayed it ever since. As always,
it got things slightly wrong: it remembered the dress perfectly, and forgot the dancer's face. She has
danced alone since then, because it forgot her partner altogether.

What a memory holds is real enough to take. So was she, once somebody asked her.

## The dress

Her resource, shown by her silhouette rather than a bar. The skirt is made of **six ribbons**, and her
skills send them out.

- **Each ribbon she wears** lowers the damage she takes, by 5%.
- **Each ribbon that is out** makes her attack and move faster, by 5%.
- **What she spends is a ribbon that is out.** Her basic skills send them out, in about 3 s for all six, and each use
  of a secondary one calls one home. So she fills up by undressing, and spending makes her safe again.
- **Ribbons come home by themselves** after 10 s, or when what they hold dies. Without a ribbon left, a skill that
  sends one out takes back the oldest.

A full skirt is slow and safe. A short one is fast and fragile.

Over the ribbons lies a second tier of shorter petals, which aren't ribbons and always stay, so that she is dressed with all six
out. They are of the same silk, dense over her hips and translucent towards the hem.

## Stitched: a new general mechanic

**Stitched:** _Tied to another enemy. Part of the damage one takes also hurts the other, and when one is
moved, the other is dragged along._

- It shares 30% of a hit. Shared damage isn't shared again and sets off nothing, as effects set off by
  effects stop there.
- It works with what everyone does: Hind Kick sends one flying, and the other is Pulled after it.
- Bosses share damage but aren't dragged.
- Items and talents can build on it: "Your burns spread along stitches", "Stitched enemies are tied to
  a third".

**Pulled** is a general keyword, which The Devil uses too.

## Damage

Her ribbons take the alignment of her weapon. She was meant to be weakly lightning, but skills take the
colours of their type, so every ribbon would be yellow, and pearl is who she is. The Silver Needle she
starts with was plain for that reason, and is weakly astral since 2026-12-29, whose moonlight is close to pearl.
With another weapon, her ribbons do change colour. As long as she deals physical or Astral damage her silk
keeps its pearl, see `SkillVfx.isCloth`, and only the sparks where she cuts are of steel.

## Kit

Numbers are in the skills' files. Any ribbon that is out counts, whatever it holds.

| Category  | Skill              | Level | What it does                                                                                                                                     |
| --------- | ------------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Basic     | **Ribbon Lash**    | 1     | Two light attacks and a heavy one with her weapon. A light hit ties one ribbon, and a heavy one two.                                             |
| Basic     | **Chassé**         | 1     | A dancing step in the direction she moves, which cuts everyone around her. Every other step ties a ribbon. For spell power.                      |
| Secondary | **Heartstrings**   | 1     | A light attack with her weapon that pulls one ribbon home, the closest to the cursor. It cuts everyone on its way, and whoever it held the most. |
| Secondary | **Fan Dance**      | 4     | Calls a ribbon home and hits everyone in front of her, harder for each ribbon she wears. For spell power.                                        |
| Offense   | **Pirouette**      | 1     | Her weapon attacks in every direction, and every ribbon is wound in. Each cuts everyone on its way home, and pulls whoever it held.              |
| Offense   | **Curtain Call**   | 3     | Drops the dress. Enemies around her are Immobilized, and each ribbon she wore unravels for damage and lies around her.                           |
| Support   | **Pas de Deux**    | 2     | A ribbon to an ally, or to an empty suit that waltzes round a spot. What it cuts heals both, and close partners take less damage.                |
| Support   | **Costume Change** | 5     | Calls every ribbon home without a cut. Each heals her and allies nearby, and her conditions are gone.                                            |
| Utility   | **Stitch**         | 1     | A needle. The first enemy it hits and the next one near it are Stitched. Alone, an enemy is tied to her instead.                                 |
| Movement  | **Glissade**       | 2     | A dodge of her own. It leaves a ribbon where she stood, and pressing it again within 1.5 s pulls her back.                                       |

**Two ways to play her.** Bare, with Heartstrings: all ribbons out, fast and fragile, and then six cuts in two seconds.
Or dressed, with Fan Dance: spend each ribbon as soon as it is out, and hit hard from inside her armor.

**The combo she is built around:** Curtain Call, and then Pirouette. Six ribbons are out, she is a third
faster and has no armor, and all six cut their way home at once.

## How it plays

1. Lash at a pack with whatever is in her hands, until most ribbons are out.
2. Stitch the big one to a small one.
3. She is fast now, and in danger: Glissade in and out.
4. Heartstrings on whoever has to go, or Pirouette: the pack arrives, and so does her armor.
5. Curtain Call with a full dress, then Pirouette for the encore.

**Co-op:** she gathers and ties, and others make it silly. Whoever hits the small one also hurts the big
one. Briar's kick sends both flying. Pas de Deux with Briar in a stampede drags a cutting ribbon through
the room.

## How it is built

Ribbons are **ties**, a general mechanic in `src/sim/ties.ts`: something between two ends, each an actor
or a spot on the ground. A kind of tie can share hits, drag along, give both ends a buff or use a skill
again and again. Hers are in `src/content/ribbons.ts`. Monsters, items and bosses can have ties too.

## Ideas for later

Sparks, none of them decided:

- **Items.** _Loose Thread:_ ribbons never come home by themselves. _Seventh Ribbon:_ one more, and it is
  red. _Shotgun Wedding:_ Stitched enemies who touch each other explode. _Tangled:_ a third enemy hit by
  Stitch joins the other two. _Left Shoe:_ after going back with Glissade, the next lash is a third one.
- **The suit has a mind of his own.** He bows when she levels up. He dances with Briar if she stands
  closest. He leaves his hat behind when a rare monster dies.
- **Monsters with ties:** a pair of Unhugged who hold hands with a ribbon and share all damage, until
  somebody cuts it.
- **Music:** her lashes are the one, two and three of a waltz, and every ribbon that is out adds an
  instrument. With a bare dress the whole orchestra plays. See `soundPlan.md`.
- **Clothesline:** a tie between two players that trips whoever runs through it.
- **Conga,** but Stitched.

## The boss: The Last Dance

Its place is a memory of its own, **the ballroom**: ankle-deep water like a mirror, a broken glass roof,
the moon far too large and far too close. The music starts when somebody steps onto the floor.

She uses the skills that she has as a class, so fighting her is also how to learn her.

1. **The full dress.** Slow, wide sweeps and heavy armor. Lashes hurt most at the tip, so the safe place
   is close to her. Ribbons that are out can be cut, which shortens the dress and weakens her armor.
2. **Partners.** She stitches players to each other. When one dodges, the other is dragged along, so the
   two have to move together. Alone, the player is stitched to the empty suit, which dances its own steps.
3. **Curtain Call.** The dress comes down over the whole floor, with gaps to stand in. After that she is
   bare of it, very fast, and hurt by everything.

**She isn't killed.** At the end the music stops, and she holds out her hand. Taking it ends the rift:
she bows, the memory goes dark, and she is standing in Slackwater Row. Everyone in the rift has unlocked
her. The loot comes whether somebody takes it or not.

## Look

Low-poly like the others, in the game's faceted style. The study for the fabric is
`docs/moonlitWaltz.html`, to be opened in a browser: a skirt bent by a formula, brighter where it turns
away from the eye, and blended halfway between additive and transparent.

- **The camera is above her,** so the skirt is a flower on the ground. It has to stay see-through and be
  drawn under monsters and warnings, or it hides the fight.
- **The colours of her dress** come from what she wears on her legs, so every outfit gives her another
  one. The Gala outfit is her own.
- **No face,** only a smooth, calm shape. Hats and masks look good on it.
- **Body:** the human one, with its slots.

## Open questions

1. **Try first:** whether the short dress feels like a thrill or like a punishment.
2. **Unlocking:** which classes are open from the start. Proposal: those that exist today, and later ones
   are met in rifts. An unlocked class belongs in the save.
3. **Being stitched to another player** can annoy as much as it amuses. Only a playtest with two can tell.
