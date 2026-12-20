# Open work

What is left to do or find out. Delete items when they are done; git keeps the history.

## To build

- **Stats without players.** The server writes to `logs/stats.jsonl` every 5 seconds even when nobody
  is connected, so the file grows for nothing and looks like someone is playing.
- **Rework the leech bomb** into a tamer base version. With about 80 monsters exploding at once, 95%
  of frames take up to 13.3 ms in `npm run perf`, and the target is 10.4.
- **The town is empty.** It needs people; the stall has no keeper yet.
- **The boss and side rooms give nothing.** Extra loot belongs there once there is loot.
- **Finding the way** by torch colour is a first try. See how it plays.
- **Retire the prototype class** once there is a second real one. Its Jumping Grenade and Leech Bomb
  live on in the Hexdealer's Spread and Judgement.
- **Reversed cards** are an idea for the Hexdealer: a critical draw gives a card with a twist.
- **Not started:** sound, loot, stat modifiers, tank and support skills, Electron, WebRTC.

## To measure

- **Compact snapshots with several players.** One player with about 150 monsters received at most
  37 kB/s in live play, which matches the simulation.
- **Two people playing with internet-like lag.** Add `?lag=150`, then read `logs/stats.jsonl`.
