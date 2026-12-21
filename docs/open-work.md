# Open work

What is left to do or find out. Delete items when they are done; git keeps the history.

## MVP-2

The scope the user set on 2026-12-21. The game becomes a looter: what drops is worth looking at.

1. **Item images:** every item has a picture.
2. **Base items for levels 1–10:** the six outfits, in play rather than only in the test wardrobe.
3. **Enemies drop loot:** base items of the area's level, at the rarities of `itemDesign.md`. This
   needs rarity and affixes.
4. **The boss drops a 3/3 item every time,** with a chance of a unique: a base with a legendary
   effect. The curios' effects are the first legendary effects.
5. **Slackwater Row** replaces the forest clearing as the hub, see `barges.md`.
6. **The drowned harbour:** one improved tileset for the rift.
7. **Feel:** the small things that make the game feel a bit off, from the user's reports (F8).

## To build

- **Shock, as the user designed it (2026-12-21),** the first status with two halves (see
  `statDraft.md`). Every lightning hit adds static build-up, a base amount plus more from attack
  damage, so attack speed fills it faster. The first fill gives Shock, which does no damage: while
  shocked, static builds twice as fast. Every fill while shocked strikes the target and those near
  it, with damage and reach from the spell power of whoever completed the fill, and refreshes
  Shock. The build-up is shared, so one player can prime and another strike. Small enemies die
  before shock; big ones strike again and again. Bosses build up half as fast. Dodging sheds the
  build-up, not Shock. The Static Sneakers' text changes with it.
- **Save and load.** The world is plain data and issue reports already write and read it, but
  nothing saves a game to continue later. With it, a reload while playing would cost little.
- **Outfits and crafting.** The user loves crafting their own gear. The first six outfits of
  `outfits.md` are in the game, in the wardrobe in the town, with pictures but no
  worn models yet. Their later pieces (hat, belt, Briar's back) and the slots by level
  wait for a level system. Crafting makes outfit pieces from resources; resources, stations and
  upkeep need a design.
- **Item images.** Generated images for items, in place of the drawn icons. `npm run images` makes
  them and `--keep` puts the chosen ones in the game. Items without a picture in
  `public/images/items/` need one, and an image `alt` first if they have none.
- **Stats without players.** The server writes to `logs/stats.jsonl` every 5 seconds even when nobody
  is connected, so the file grows for nothing and looks like someone is playing.
- **Rework the leech bomb** into a tamer base version. With about 80 monsters exploding at once, 95%
  of frames take up to 13.3 ms in `npm run perf`, and the target is 10.4.
- **The town is empty.** It needs people; the stall has no keeper yet.
- **The boss and side rooms give nothing,** and rare monsters only heal. Only the chest, the
  curio cabinet and the wardrobe in the town give items. Monster drops need rules for who they are reserved for.
- **Rarity and affixes.** Items have fixed stats for now, and only the test chests give them. The
  curios in the cabinet are the first that do more than stats; their numbers are a first guess.
- **Curios have no worn models,** and a follow-up hit, such as the cleaver's, shows no number.
- **Force and spirit** have no effect yet. Soulrend waits for the user's thoughts on resources.
- **More monsters with types.** Fire, cold, nature and static have monsters now; kinetic, force and
  spirit have none. Co-op scaling of packs and bosses from the stat draft isn't built.
- **A balance script and test,** see `balance.md`: print time to kill and to die for every monster and
  class, and keep each monster within its band.
- **Balance of the effects** is a first guess. Bleeding and burning each add roughly a fifth to a
  third of the damage of their type over time.
- **The inventory is a plain grid for now.** The user is shaping a twist: a briefcase to manage, with
  interactions and room to grow, such as saddlebags that add space, and leaving the rift by other
  means than at will.
- **Items on the ground all look like the same bundle.** Each kind could have its own model there.
- **Worn models exist for the hat and the saddlebags only,** as a proof of the mechanism. More wait
  for a lasting visual style.
- **Kill credit for burning and poison** goes to whoever gave the buff last, because `giveBuff`
  overwrites `source`. In co-op, a teammate's single stack can take a Kindling Pouch or Spore Crown
  kill. It needs a design for shared credit.
- **Storms strike inside walls** too, where nobody can stand. It only looks odd.
- **More players who join later** don't make an open rift harder. It goes by who was there when it was
  opened.
- **Finding the way** by torch colour is a first try. See how it plays.
- **Retire the prototype class,** if the user agrees. Players can't choose it any more, but most
  game tests and the default of `npm run perf` still use it, and so does everyone who hasn't
  chosen a class yet.
- **Reversed cards** are an idea for the Hexdealer: a critical draw gives a card with a twist.
- **Game tests fail under load.** With the machine busy (load average about 6, after an image run),
  `npm run verify` failed on 3 to 6 game tests that pass alone, mostly on timing. Find which waits
  depend on wall-clock time.
- **Slackwater Row and the drowned harbour,** see `barges.md`: the hub as a town of barges with
  Innsmouth, its bar, and the first memory of the Bloom. Meshy suits large composite pieces (its stall
  fits once shaded our way; its bollards don't, see `npm run models:sheet`), and the game's prop
  material would need textures for them.
- **Not started:** sound, Electron, WebRTC.

## To measure

- **Compact snapshots with several players.** One player with about 150 monsters received at most
  37 kB/s in live play, which matches the simulation.
- **Two people playing with internet-like lag.** Add `?lag=150`, then read `logs/stats.jsonl`.
