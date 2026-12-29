# Items: rarity, affixes and crafting

The design agreed with the user. It follows Path of Exile 2 in shape, and
answers what the user finds wrong there: affixes an item is worthless without, crafting that is
nearly all gambling, too few real choices, and uniques that can't be improved. Outfits and base items
are in `docs/outfits.md`.

## Shapes in the bag

Every item is a rectangle, sized to its picture: how large and how detailed it is, and whether it
stands, lies or is square. Odd shapes, such as an L, are hard to fill with a picture (the user,
2026-12-21). Jackets, skirts and trousers are 2×3, since they hang tall; gloves, boots and hoof
pieces 2×2; back pieces 3×2.

## Rarity

| Rarity    | Colour | Prefixes and suffixes        |
| --------- | ------ | ---------------------------- |
| Common    | white  | none                         |
| Magic     | blue   | up to 1 and 1                |
| Rare      | yellow | up to 2 and 2                |
| Legendary | orange | up to 3 and 3, 5 or 6 in all |

- **A common item** has its base values (attack damage, spell power, armor, health and so on) and
  may have an **implicit**, which comes with its base. So far one piece of some outfits does, see `outfits.md`. Implicits
  may be small behaviours as well as stats, using the same item reactions as curios. They make
  levelling about more than larger numbers. In the endgame, any base can be found with any implicit
  at the highest item level.
- **Raising the rarity** (white to blue to yellow to orange) raises the base values too, and costs an
  investment. With time, a white item can become a legendary.

## Affixes

- **An affix starts at a random tier** of those that the item's level opens, and can be upgraded or rerolled.
- **Must-have affixes are guaranteed, not hoped for.** Where a slot has one, such as move speed
  on feet and hooves, an item's first prefix is always one of that family.
- **Trade-offs instead of must-haves.** A family offers choices of equal worth: 25% move speed, or
  20% and 5% more damage, or 20% and some armor. Only one of a family per item. This is the main tool
  for anything very desirable: it becomes guaranteed or likely, but comes with a choice. Briar has
  two hoof slots, so she makes the choice twice.
- **Flat values, not percentages,** for might, precision, ferocity, haste and Healing Power (the user, 2026-12-24), so that they can
  scale into the endgame. They are points: one is 1% at level 1, and it takes twice as many every ten levels
  of whoever has them. What a class has by nature stays the same at every level. Other percentages stay.
- **Might** is the general stat for increased damage (the user, 2026-12-25). It is a rating like precision, and adds
  up with other increases, while "more" multiplies.
- **Stats against a status** (`againstStatus.ts`) fill the pool until there are more interesting affixes. Each
  stat is a family. Those that attack are on weapons and gloves, those that defend on armor. A status that
  takes away control gives twice as much, as it is harder to get.
- **Wording:** `+9 healing power` is a stat that always counts. One with a condition is a sentence, `Gain 20
precision against Airborne enemies`, without a plus. Neither ends with a full stop.
  Only the numbers that rolled are lit. What an affix opens its item to comes last. Values are whole
  numbers, also with Affix Power.
- **Order:** a tooltip lists prefixes and then suffixes, each by their stats in the order of the character sheet
  (`statOrder.ts`).
- **Affix Power** multiplies what an item's other affixes rolled. The affixes that give it aren't raised.
- **"More" multiplies.** Increases add up; `moreDamage` multiplies across its sources, after them,
  for trade-offs such as "and 6% more damage".

## In the engine

Built (2026-12-22) with the first set of `affixes.md`:

- **An item keeps what it rolled:** its level, each affix with its value, and a rare's or a
  legendary's name. Balance changes never rewrite owned items. Rarity is counted from the affixes,
  never stored, by `getRarity`; a unique is a base with an item reaction, `isUnique`.
- **Colours:** white, blue, yellow and orange for the name and the frame, in the tooltip, the bag
  and on labels; a unique's name is verdigris green, with "Unique" under it. Prefixes are listed in
  blue and suffixes in green, under the base values; a condition that doesn't hold now is dimmed.
- **Base stats stand out** in the tooltip: a weapon's damage, attack speed and damage per second, or the main stat of
  anything else, which is the first it has in the order of `listBaseStats`, and the others smaller.
  What it deals is a bar with a piece for each type, striped where it is weak alignment and so gives
  way. An item without damage leaves the rest of its bar empty. The character sheet has the same bar
  for everything worn, see `alignmentBar.ts`.
- **Numbers and their icons stand on one baseline,** and each icon is as tall as the digits beside it, by what is drawn (the user, 2026-12-29),
  see `createDigitIcon`. The three of a weapon are two to three times as far apart as each is from its icon. All of it goes by the font's own
  height, as players have different ones, and three that don't fit beside each other are drawn smaller, see `fitNumbers`.
- **Tooltips say what would change in all** (the user, 2026-12-29), in one list inside the tooltip of the item, "If you wear it": every
  difference added up over the whole gear, with what the old item takes along, base stats and affixes together. DPS comes first, as a number.
  There are no percentages of change and no score, and nothing else is marked, on this item or on the worn ones.
  An item that is worn has no list. Gains are green and losses red, each with its sign. `compareGear` in `gearComparison.ts` works it out for
  whatever view needs it: what the gear comes to as it is and as it would be, by the simulation's own sums. `gearChangeText.ts` says how it reads.
- **It compares only while Shift is held** (the user, 2026-12-29): then the list shows, and what is worn beside it. Otherwise a tooltip is only about
  its item, and its last line says how to compare. The list takes the place of that line and the tooltip grows downwards, so that nothing
  moves under whoever reads it, unless the window is too low.
- **DPS is that of the weapons in hand taking turns,** as light attacks do, each as fast as it is itself, with all pellets and without anything
  else that their wearer has, as in the tooltip of a weapon.
- **What only counts sometimes has a line of its own** with its condition, last, and is never added to the plain stat. What the gear alone decides,
  such as Swashbuckling, counts as a plain stat or not at all. What only texts describe is listed by its text, and a unique by its name.
- **The list leaves out** alignment, of which none is better than another, Affix Power, which is in the numbers that it raised, and what does
  nothing for the wearer.
- **It compares with what a right click would take off,** or with what is in the slot that the item is held over. A two-handed weapon
  compares with both others. If the window is too low for the list, it has two columns.
- **Affixes are content,** one file per family in `src/content/affixes`, listed in `allAffixes.ts`.
  `rollItem` in `src/sim/affixes.ts` rolls them with the world's random numbers.
- **Every affix rolls in a tier** (the user and Nessa, 2026-12-26). An item has the best five that its level opens, T1 being the
  best. Better ones are rarer, 5%, 10%, 20%, 30% and 35% from T1 to T5 (the user, 2026-12-28: it "makes T1 kinda rare find"). The idea is less "this item is bad, roll again" and more "this is a good base, now upgrade it".
- **Amounts get new tiers with the item level** (`AffixDef.grows`), such as armor, health or points of precision. There are three at level 1,
  one more at each level up to 5, and then one at every other level. From level 5 on T3 follows the curve of `progression.md`, and T1 and T2 are
  ahead of it, so that a good item isn't outdated two levels later. So Might is 3, 4 or 5 at level 1, and 7 to 11 at level 10.
- **Percentages, durations, distances and counts** have the tiers that are written for them, which is one or two today. Simple
  prefixes have a second one from level 6 on. Conditional suffixes wait for the user's pass over them.
- **Tiers never overlap,** so an affix's tier follows from its value and is stored nowhere. Holding Alt shows it in tooltips.
- **A base gives the same at every item level** (the user, 2026-12-24), so that nobody has to replace
  their gear at every level. The next base is the upgrade: weapons and clothes have those for levels 1 to 7 and
  others from 8 on (the user, 2026-12-28, for levels that come faster). The next are planned for 12, 16 and 21, see `defineHigherBase` and `docs/outfits.md`. Only the one for the level drops, is sold or comes out of a bet
  (`ItemDef.dropLevels`), and those that players own stay as they are.
- **An affix asks for tags in each slot by itself** (`AffixDef.rollsOn`): any item there, or one with at
  least one of the tags in a list. An item worn on several slots needs only one that allows the affix.
  `canRollOn` is the only place that decides.
- **Any item can be given tags** (`ItemDef.tags`), such as single-wielding, from the list in
  `src/content/itemTags.ts`. Weapons also have some for being what they are: their kind, melee or
  ranged, attack or spell, for one hand or two. `getItemTags` gives both together, and nothing writes the latter down twice.
  A weapon's weak type, such as fire, is one of them.
- **An affix may alter its item** (`AffixDef.alters`): give it tags, which open it to other affixes, or a
  weapon another weak type. Such an affix is rolled first, and the rest by what the item is then. A type that
  the weapon has already is never rolled. The tooltip says what it opens the item to, from `alters` itself.
- **A shelved affix is never rolled** (`AffixDef.shelved`), but stays in the code, and works as before on
  items that have it. It is for ideas that have no home yet. `listAffixesFor` leaves it out.
- **A line break in an affix's text** begins a new line of the tooltip.
- **Item tooltips are 30 times their text wide,** whatever they say. Of the 45 lines that affixes had on
  2026-12-24, 40 fit on one line. Only a window without room for three side by side makes them narrower:
  an item, and both weapons that are worn instead. Without that room left of the item's own, the two are below each other, and only as
  a last resort the item's own moves.
- **Conditions are pure,** of facts the simulation keeps about the wearer (how long it has stood
  still or moved, since its dodge, its health, whether another player is in its presence), and are asked whenever stats are.
- **What an affix comes to now** is worked out in `src/sim/wornAffixes.ts`, from what it rolled and the Affix
  Power it gets, and everything asks there. Tooltips show the value as it is, or would be once worn, and mark
  a raised one with an arrow. The key for affixes' names also shows by how much, what
  each value could have rolled in its tier, and what is too small for the text, such as how often it happens (`AffixDef.details`).
- **A base can be worn from two levels before it drops** (`getRequiredLevel`), and the first ones by anyone. The level only counts
  when something is put on: what is worn stays, and one can do anything else with the item (the players, 2026-12-28).
- **An affix may need something of what is worn** to do anything at all (`AffixDef.needs`), such as an empty
  off hand. The buffs it lists in `ownBuffs` go as soon as it stops, and what it remembers too, if that is
  `transient`.
- **An affix may remember things,** such as which enemies it has hit, in a state it declares with
  defaults. See `decisions.md`.

## Drops

Built (2026-12-22), a first guess to tune in play. Monsters that die in the rift drop wearable base
items, outfit pieces and plain bases alike, rolled on the server, and the
boss sometimes a unique.

- **What drops is content.** An item's `drop` is its weight among the kinds that drop, and the
  chances are one table, `src/content/dropTable.ts`. A monster's kind or buff names its rank there:
  elites, titled ones and the boss. Chests name theirs too.
- **Drops suit the body of whoever they are for,** so their owner is known before they are rolled. What
  drops for sure, such as from the boss, named monsters and chests, is always something they can wear.
  What drops by chance is rolled once more if it isn't, at the same rarity: a quarter of all items fit
  only the other body, so that is one drop in sixteen, to give to a friend.
- **How many, by unit** (see `progression.md`): an ordinary unit 18% for one item, and a magic one 50%. The
  members of a unit share the chance.
- **Rares, chests and the boss have a budget** (the user, 2026-12-26), `LootRank.budget`: an amount of worth, see Scrap and
  shops, by the level of the rift, which items and mementos fill. So the same chest has one good item and little else, or several
  modest ones and a memento. Each thing is worth at most a quarter more than what is left, and of three that fit, the
  best is taken. What can't be filled is lost. The last of a unit to die drops all of it.
- **A rare always drops an item,** at least a magic one, and three things at most.
- **Rarity** weighs common 80 and magic 20. A step up moves half of the common and magic weights up
  one rarity: magic and rare units and side room chests take one.
- **Side room chests** give every player in the rift about three items, and five things at most. Whoever opens one opens
  it for all.
- **The boss** gives every player in the rift one item, with 3 to 6 affixes by the level of the rift, or with a 30% chance a unique.
  Only mementos fill the rest of its budget, so an item that rolled poorly comes with more or better ones.
- **Item level** is the rift's `level`, within 1 to 10. One item in five is one level higher and one in ten two (the user, 2026-12-27),
  also in shops, `LootTable.higherLevels`. So the bases that start at 8 turn up from rift 6 on. A shop asks twice as much for
  one as long as no rift drops it at its own level.
- **New players** get most of their first items from a queue that suits their class, in place of random ones, see `progression.md`.
- **Whose:** what chests and the boss give is for each player, and any other item for the next one in
  turn. It is reserved for 20 s, then free for all, see `decisions.md`.
- **Seen:** rare and legendary drops raise a beam in their colour that sinks to a glow after a few
  seconds, and a legendary lands with a ring and sparks. Uniques do the same in verdigris, whatever
  their rarity. A label shows whose an item is while it isn't yours.
- **Uniques that drop** are the curios, Overlock, Shelf Defense, The Fence, High Horse and the Honse Mask for now, with as many affixes as what the boss gives. An item
  marks itself as one that drops by its `drop` weight, among the uniques only.
- **Unidentified uniques:** a kind of unique that nobody in the world has picked up yet drops
  unidentified. Its label reads "Unidentified unique", and its tooltip shows the outline of its cells
  and "Pick it up to learn what it is"; clients hear nothing else of it, so nothing can be peeked
  at. Picking it up reveals it: the kind is discovered for everyone, with a burst of verdigris at the
  finder and "Discovered: <name>" on every player's screen, and what else of the kind lies on the
  ground or drops later comes identified. Discovery belongs to the world and is saved with it.

## Scrap and shops

Built (2026-12-23), with first guesses for numbers, in `src/content/tradeTable.ts`.

- **Scrap is the currency.** It belongs to the player, like the locker, and all of their characters spend it.
  For now it only comes from selling.
- **Worth** (`itemWorth.ts`) goes by affixes and item level (the user, 2026-12-26), so that one can see why one rare costs more than
  another. A common item of level 1 is worth 4, and each affix multiplies that: by 1.46 for the worst roll that the item's level
  allows, by 2.25 for the best, and by about 1.76 on average. The tier counts first, and then the roll within it. The effect of a
  unique adds 15. All of it grows along the curve of `progression.md`. What is sold, bought and dropped goes by this.
- **A rare of level 1** is worth 17 to 53, mostly about 28, and a legendary 48 to 182. A shop asks for 4 times that, and the curio
  dealer for 8 times. A bet costs the same whatever comes of it.
- **Starting gear sells for nothing,** to be rid of it. It is what is common and has no item level.
- **Every player has their own shelves,** which change when a boss dies: weapons at the parts dealer, clothes
  at the gardener, and a few rares and legendaries at the curio dealer. The bartender only buys, apart from what is there for testing, see Crafting. Items are of
  the level of the highest open rift, and never uniques.
- **Stock is varied** (the user, 2026-12-26): every kind of weapon and every place for clothes that a shop deals in comes up at least
  once, and up to three times. The curio dealer has too few items for that, so theirs are all of different kinds.
- **Buying by hand:** something carried off a shelf is paid for when it is put in the bag or worn, and goes
  back when it is let go of anywhere else.
- **Clicks:** a right click gets things to the player: it buys from a shelf, takes out of the locker, and
  puts on or uses what is in the bag. A click with Ctrl, or with Cmd on a Mac, sends things across: from the bag to
  the shop or the locker that is open, or else to something worn that buys things (see The Fence), or else onto the ground, and from there into the bag. What is worn has
  to be taken off first to be sold. The key for using things closes a shop or the locker.
- **The gambler takes bets** on a kind of weapon, or on a place where clothes go. One pays 40 times what a
  common item is worth, as much as a rare costs in a shop, and gets one that is magic (75%), rare (21%) or
  legendary (4%), or in one of 300 a unique. There are no refunds. It is a sink for scrap.
- **What was sold can be bought back** in the same shop for what it paid, until the next boss dies.
- **What was bought can be given back** (but for stacks, which are always worth their count) for what it cost, to any shop, until it or any of the player's
  characters leaves town, or the server restarts.
- **Shopkeepers wear what they were sold** (the user, 2026-12-24): the highest item level for each place on
  their body, and of two alike the rarer. Everyone wears anything, which is only for show, but what they love
  always comes first. Once it can't be bought back, it is theirs for good. What was only given back stays
  on the shelf. Each player sees them in what they sold themselves, as with the shelves.
- **Shopkeepers may take what is dropped right in front of them** (the user, 2026-12-25), one time in three.
  They look at it, at the player, at it again, and grab it. What they scorn stays there, and they complain about
  it half of the time: the curio dealer about anything below rare that isn't a unique or loved, the gardener about weapons,
  and the others about plain things. It is
  a joke rather than a loss: it is on their shelf for a fifth of what they would have paid, and gone with the
  next boss like anything sold.
- **A shopkeeper in clothes they love runs a better shop** (only those since 2026-12-27, so that there is less to
  manage), with more on the shelf and better rarities, from the next
  time a boss dies, and the gambler has better odds. Only what they have for good counts, or one could
  dress them up for a bet and buy everything back. It is measured against the highest open
  rift, so clothes go out of fashion. Each place counts for the level of what they love there plus 5, or for
  nothing. Selling them anything else never makes a shop worse, and nobody ever has less than without clothes.
- **The bartender is the safety net:** every shop counts as dressed at least like the bartender in what they
  love, less 5 levels. Whoever doesn't care for dressing people up sells everything there, and some of it helps.
- **Selling pays the same everywhere,** or there would be only one place to sell.
- **What they love:** the parts dealer Lineworker’s and Welder’s, the gardener Gala, the curio dealer patchwork and
  uniques, the gambler Courier’s, the bartender Dredger’s, and each a hat and a belt. The player never sees a
  number: a shop says what its keeper wishes for, and marks what they would love to put on
  in the bag, with a coat hanger.
- **Later:** changing how clothes look without changing what they do, also for shopkeepers.

## Crafting

Gambling should be 5–10% of crafting, not nearly all of it as in Path of Exile 2, while keeping the
feeling that there is always something to do and a safe way to improve.

- **Mementos** (the user, 2026-12-25) are what one crafts with, as currency items are in Path of Exile. The
  Bloom is mildly psychic, and rifts are made of what it remembers. It doesn't understand the small things that
  people once owned, so it gives them strange properties: common objects with uncommon ones, as in Control
  or The Lost Room. What a memento does is what the Bloom thinks the thing is for.
- **They are used up on an item** with a right click on the memento and a left click on the item. They lie in
  stacks, which sell whole, and drop from monsters and chests with their other loot. Later
  they mostly come from salvaging. The bartender sells them only for testing.
- **Each says what it is worth, and from which rift on it drops** (`MementoDef.dropsFrom`), so that nobody finds one long before it is of use:
  a thread as soon as items of its colour drop by the way, the Elevator Button from rift 3, the Snow Globe from 4 and the Spirit
  Level from 6.
- **The player sees what could come of it** before they click, with the chances, if it isn't too much to list.
- **Threads add one affix** (`defineThread.ts`), by the same rules as drops, to items of their own colour: White, Blue,
  Yellow and Orange Thread (the user, 2026-12-25), as players know rarities by colour. An item becomes the next
  rarity with its first, third and fifth affix, and can get to six. They are most of the mementos that drop, about 6 in rift 1 and
  14 in rift 10 for one player, as every affix takes one. Mementos that belong together share a theme.
- **Winding keys** (`defineWindingKey.ts`) turn one affix into another of its family, whose tier
  and value are rolled again as for a drop. A family is a wheel in the order of the item workshop: the Winding Key goes to the
  next one, the Mirrored Winding Key to the previous one, and the Chaotic Winding Key to any other, where the two
  next to it have disadvantage. The wheel skips what the item couldn't roll, and an affix that is alone on it
  can't be turned. A family keeps the reason why someone wanted the affix, and changes the rest: the stat of one with a condition, Move
  Speed on boots, or being a resistance (the user, 2026-12-27). So the order of affixes in `allAffixes.ts` is part of the game's design.
- **The Snow Globe** replaces a prefix with another prefix that the item can have, or a suffix with another suffix, never the same one. Meant to be rare.
- **The Spirit Level** (by the lead developer) makes all other affixes as good a roll within their tiers as the chosen one, for better or
  worse. One with few values gets the closest that isn't better, so that levelling back and forth can't climb. Tiers stay as they are.
- **The Elevator Button** (by the lead developer) raises an affix by one tier, up to the best one for the item's level. It is as good a roll
  there as it was before, so the best of one tier becomes the best of the next (a player, 2026-12-28). Tiers don't overlap, so it is
  always better than before. It does nothing for an affix with one tier.
- **An affix that altered the item** can be turned or replaced too, and those that came with it stay, even if the item
  couldn't roll them any more. This allows combinations that never drop, which is what the user wants
  crafting to be (2026-12-25). Keep it.
- **Not there yet:** a choice between offered affixes, and rerolling only an affix's value.
- **Raising the item level** opens better tiers for its affixes, up to the base's cap. Early outfit pieces stop
  early, so that later outfits are worth moving to.
- Later: moving affixes between items of the same slot, and extracting unique effects.

## Uniques

Rarity is counted from affixes (the user, 2026-12-22): 1–2 magic, 3–4 rare, 5–6 legendary. A
**unique** is an item with an extra effect on top of its affixes, whatever their count.

- **A unique effect is an item reaction**, a module of behaviour like the curios' (see
  `src/sim/moments.ts`). That is what makes moving and extracting them possible.
- **A unique's effect may need something of what is worn** (`ItemDef.needs`), with buffs that go when it is gone
  (`ItemDef.ownBuffs`), the same as for affixes.
- **Overlock** (the user, 2026-12-24) is a rapier made of a sewing machine. While Swashbuckling, every swing
  that hits gives 5% attack speed for 4 s, once however many it hits, up to 150%. Each swing runs out by
  itself (`BuffDef.stacksEndAlone`), so the speed sinks gradually. It came from of Rapid Slashes.
- **The Fence** (the user, 2026-12-26) is a piece of fence in both hands, 5 by 3 cells large, and someone who buys stolen goods. That is all
  it does, as being able to sell things right there is funny enough. Anything can be sold to it anywhere by dropping it on it, worn or in
  the bag, for 80% of what a shop pays, and while it is worn also with Ctrl and a click in the bag. Weapons are sold like anything
  else, and a right click swaps it for one. It never sells anything back or refunds anything, so uniques ask first. An item buys
  things by declaring it (`ItemDef.buys`), see `sellToItem` in `src/sim/trading.ts`.
- **High Horse** is the user's saddle: a humanoid ally rides on its wearer's back, see `src/sim/riding.ts`. They click
  the wearer or press F, and again to hop off. In a fight only F does it, as clicks are for skills there. The
  mount's move speed counts as a whole for the rider's damage, so 80% is 80% more.
- **Honse Mask** (the user, 2026-12-25) turns whoever wears it into a honse, see Forms. Its six affixes say "Honse"
  and do nothing.
- **An item may have affixes that it always has** (`ItemDef.inherent`). They count towards its rarity, and no memento
  changes them. Those that belong to a single unique have an empty `rollsOn`, so they roll on nothing else and need no tag.
- **A unique is a base with a fixed effect,** and its affix slots stay open to crafting, so unique
  boots can still have move speed. No negative affix as a tax.
- **A unique may force some affixes,** such as burning ones for an effect about burning. An
  exception, not the rule.

## Forms

Built (2026-12-26) for the Honse Mask, and meant for classes that change their shape. See `src/sim/forms.ts`.

- **A form is another body** with its own slots, model, speed, health and skills, in `src/content/forms`. Class,
  level, stats and resource stay.
- **Nothing remembers that someone changed.** What makes them so decides it, which so far is an item that they wear
  (`ItemDef.turnsInto`). A buff or a skill would be asked for in the same place, `getFormName`.
- **What the new body has no place for falls to the ground,** also on the way back. It is theirs alone for 20 s,
  and shopkeepers don't take it.
- **Skills are those of the form,** and what the player chose for their slots waits for them.
- **Nobody changes by picking something up:** such an item goes in the bag, however free its slot is.

## Costs, not decided

- **Gathering:** minigames that give base materials, the world's own resources: cloth, leather,
  rubber, steel and copper, and the scarce ones (cobalt, neodymium, lithium, gold) for the best
  work. An outfit needs what it is made of.
- **Salvaging:** breaking down items gives the materials for their rarity, so that adding affixes to
  yellow items takes what yellow items break into.

## Worth of stats

Every stat has a worth per point, so that "of equal worth" can be checked by a test. Guessing every
worth is hard, so a script should measure it: give a test character one point of a stat and see how
much faster they kill or how much longer they live, with the numbers of `docs/balance.md`. Synergies
won't show, but it starts from data and follows the game when it changes.
