# Open work

What is left to do or find out. Delete items when they are done; git keeps the history.

## Before merging `ability-vfx`

- **Leech bomb on a packed crowd** is too slow. In `npm run perf`, 95% of frames take up to 27.7 ms
  on WebGL 2, and the target is 10.4. Everything else is within it. The likely cause is many large
  see-through shapes on top of each other, which is not confirmed.
- **Give each effect its own file.** `render/three/effects.ts` knows every style, so adding one
  means returning to it, to the list of styles and to the durations in `scene.ts`.

## To build

- **Trust budget.** Believe a client about where its player was and whether it dodged, until
  disagreements use up its trust. Then the server decides. Today disagreements are only logged.
- **Own hits on moving monsters** are judged by where the server has them, not by what the player
  saw. With a swarm on a local network, about 4% of one player's hits weren't shown at once.
- **Stats without players.** The server writes to `logs/stats.jsonl` every 5 seconds even when nobody
  is connected, so the file grows for nothing and looks like someone is playing.
- **Not started:** sound, loot, stat modifiers, tank and support skills, Electron, WebRTC.

## To measure

- **Compact snapshots with several players.** One player with about 150 monsters received at most
  37 kB/s in live play, which matches the simulation.
- **Two people playing with internet-like lag.** Add `?lag=150`, then read `logs/stats.jsonl`.
