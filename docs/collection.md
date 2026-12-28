# The collection

A design that the user and the lead developer agreed on (2026-12-26). Its first part is built: handing in, the list, rewards,
marks on drops, and the tiers at the riftstone. The idea is the user's, after the big logbook of Monster Train 2: a large
goal to fill in over a long time.

## How it works

- **A list of all appearances,** split into outfits, single items, uniques and so on. What is missing is a silhouette. A
  unique that is missing shows only "???" and a hint.
- **Handing in an item at the tailor's barge unlocks its appearance,** and uses the item up. Any copy counts, whatever its
  rarity and affixes. So each find is a small choice: wear it, sell it, or hand it in.
- **All characters of a player share one collection,** as they share the storage.
- **What is still missing has a small mark,** a button to sew on: on the ground, in the bag, in the locker and in shops.
- **Rewards are scrap and looks, never stats,** or else collecting would be a duty. Milestones may give special looks.
  So far all of them are scrap, as placeholders, in `src/content/collectionTable.ts`.
- **Uniques are used up like anything else,** and have rewards of their own, a good one for each. A unique is outclassed
  sooner or later, until the endgame, where duplicates are common.

- **Outfits are those that the pictures were made in,** which the code knows (`src/content/allOutfits.ts`). There are ten: six
  of seven pieces in rifts 1 to 7, and four of eight from rift 8 on. An outfit is finished with all its pieces, for two legs
  and for four: skirt and caparison, shoes and hoof pieces. What a character can't wear drops for them too, but
  rarely, as it is rolled once more (`rollPlanned`). So a player with characters of both bodies finishes outfits sooner,
  and choosing what drops will help everyone else.
- **An outfit has two rewards:** a small one for all the pieces that one body wears, and the large one for all of it.
- **Only what is in the bag can be handed in,** never what is worn. Anything rare or better, and any unique, is asked about
  once more.

## Opening rifts

The riftstone offers tiers instead of single levels: rifts 1 to 7, and 8 to 10. Each shows how much of what drops there has
been collected, as a bar. The 7 plain pieces that drop anywhere count for the first tier, and uniques for none. Each level is a step, one of which is chosen in all, at first the player's own, see `progression.md`. One button below opens it.
The rules and the scaling of rifts stay as they are.

This fits what drops where: of the 130 pieces of gear, 54 drop only in rifts 1 to 7, and 58 only from rift 8 on. The
other 18 drop anywhere: the uniques, which have a track of their own and of which two begin at level 8, and 7 plain ones.

## How long it takes

Measured with `npm run collection:pace` (2026-12-28), for someone who plays alone with one character and hands in
everything new. They open every level of a tier once, and then its highest. What shops and the gambler sell isn't counted.

| One character       | Rifts | 50%     | 90%      | 100%      |
| ------------------- | ----- | ------- | -------- | --------- |
| Warden, a cervitaur | 1–7   | 2 rifts | 22 rifts | 92 rifts  |
|                     | 8–10  | 2 rifts | 18 rifts | 66 rifts  |
| Dancer, a human     | 1–7   | 2 rifts | 20 rifts | 103 rifts |
|                     | 8–10  | 2 rifts | 20 rifts | 69 rifts  |

Half of a tier comes almost by itself, and the last few pieces take most of the time. A given unique drops about
once in 40 rifts. High Horse never does for someone with two legs, as bosses only give uniques that the finder can wear.

## The last few pieces

The user's principle: the game has randomness, but the player can control it. Whoever opens a rift will choose which kind of
item is more likely to drop in it. The user hasn't thought this through yet. Ideas of the lead developer:

- One chooses a slot, such as hats, as the list is sorted by it anyway.
- It could cost scrap, which the collection pays out, so that each feeds the other.

## In this order

1. The collection: handing in, the list, rewards, marks on drops, and the tiers at the riftstone.
2. Choosing what is more likely to drop.
3. Wearing the looks (TASK-95), which every body, skirt and form has to cope with.

## To decide

- How those whose characters all have two legs get High Horse, other than from the gambler.
- What uniques and milestones give.
- Whether one mannequin at the tailor's shows the latest finished outfit. One for each would be far too many.
