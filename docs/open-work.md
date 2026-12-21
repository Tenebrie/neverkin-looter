# Open work

What is left to do or find out. Delete items when they are done; git keeps the history.

## To build

- **Stats without players.** The server writes to `logs/stats.jsonl` every 5 seconds even when nobody
  is connected, so the file grows for nothing and looks like someone is playing.
- **Rework the leech bomb** into a tamer base version. With about 80 monsters exploding at once, 95%
  of frames take up to 13.3 ms in `npm run perf`, and the target is 10.4.
- **The town is empty.** It needs people; the stall has no keeper yet.
- **The boss and side rooms give nothing,** and rare monsters only heal. Items exist now, but only
  the test chest in the town gives them. Monster drops need rules for who they are reserved for.
- **Items do nothing yet.** Armor and damage are only shown. Rarity, affixes and stats come next.
- **The inventory is a plain grid for now.** The user is shaping a twist: a briefcase to manage, with
  interactions and room to grow, such as saddlebags that add space, and leaving the rift by other
  means than at will.
- **Items on the ground all look like the same bundle.** Each kind could have its own model there.
- **Worn models exist for the hat and the saddlebags only,** as a proof of the mechanism. More wait
  for a lasting visual style.
- **Storms strike inside walls** too, where nobody can stand. It only looks odd.
- **More players who join later** don't make an open rift harder. It goes by who was there when it was
  opened.
- **Finding the way** by torch colour is a first try. See how it plays.
- **Retire the prototype class,** if the user agrees. Players can't choose it any more, but most
  browser tests and the default of `npm run perf` still use it, and so does everyone who hasn't
  chosen a class yet.
- **Reversed cards** are an idea for the Hexdealer: a critical draw gives a card with a twist.
- **Not started:** sound, stat modifiers, Electron, WebRTC.

## To measure

- **Compact snapshots with several players.** One player with about 150 monsters received at most
  37 kB/s in live play, which matches the simulation.
- **Two people playing with internet-like lag.** Add `?lag=150`, then read `logs/stats.jsonl`.
