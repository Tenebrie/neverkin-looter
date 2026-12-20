# Open work

What is left to do or find out. Delete items when they are done; git keeps the history.

## To build

- **Trust budget.** Believe a client about where its player was and whether it dodged, until
  disagreements use up its trust. Then the server decides. Today disagreements are only logged.
- **Own hits on moving monsters** are judged by where the server has them, not by what the player
  saw. With a swarm on a local network, about 4% of one player's hits weren't shown at once.
- **Not started:** sound, loot, stat modifiers, tank and support skills, Electron, WebRTC.

## To measure

- **Leech bomb on a packed crowd,** before merging `ability-vfx` into `main`. With 150 monsters at
  3456x1818, 1 frame in 20 took over 12 ms on WebGPU and 17 ms on WebGL 2, with a worst of 29 and 36. A 120 Hz screen allows 10.4. Everything else stayed under 8 ms for 95% of frames.
- **Compact snapshots in live play.** In a simulation with about 130 monsters they took 39 kB/s
  per player, down from 951.
- **Two people playing with internet-like lag.** Add `?lag=150`, then read `logs/stats.jsonl`.
