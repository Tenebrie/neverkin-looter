# Open work

What is left to do or find out. Delete items when they are done; git keeps the history.

## To build

- **Trust budget.** Believe a client about where its player was and whether it dodged, until
  disagreements use up its trust. Then the server decides. Today disagreements are only logged.
- **Own hits on moving monsters** are judged by where the server has them, not by what the player
  saw. With a swarm on a local network, about 4% of one player's hits weren't shown at once.
- **Projectiles in flight** are invisible. Only the warning where they land shows.
- **Not started:** sound, loot, stat modifiers, tank and support skills, Electron, WebRTC.

## To measure

- **Compact snapshots in live play.** In a simulation with about 130 monsters they took 39 kB/s
  per player, down from 951.
- **Two people playing with internet-like lag.** Add `?lag=150`, then read `logs/stats.jsonl`.
