# entailorment

A co-op ARPG looter for 1-4 players, and an experiment in agentic development. Not a product.

## Commands

- `npm run dev`: run the game server and client. Add `?lag=100` to the address to
  simulate 100 ms of lag. `npm run dev -- --host` lets others on the network join.
- `logs/stats.jsonl`: written while `npm run dev` runs. What the server and every client measured,
  such as ping, frame times, corrections and input gaps.
- `npm run verify`: every check. Must pass before work counts as done.
- `npm run format`: fix formatting

## Structure

Lint enforces these boundaries.

- `src/sim`: game rules. Deterministic, and never knows about specific content.
- `src/content`: definitions of actors, skills and so on, which may contain code. Runs inside the
  simulation, so the same rules apply. Uses the engine only through `src/sim/api.ts`.
- `src/content/looks.ts`: appearance, kept apart so a server never loads it.
- `src/net`: messages and connections, shared by client and server.
- `src/server`: runs the simulation and has the final say.
- `src/client`: input, prediction and drawing. Never decides game outcomes.
- `src/client/render`: the `Renderer` interface and its implementations. `?renderer=flat` opens
  the top-down debug view.

## Working rules

- Test behaviour with fixed test data, never live balance values.
- Once the user accepts a feature, don't change its tests without asking.
- If a rule can be a type, lint rule or test, make it one instead of writing it here.
- Keep this file under a page. Read `docs/decisions.md` before changing architecture, and
  replace outdated entries there rather than adding new ones. No progress logs.
- `docs/open-work.md` lists what is left. Delete items when they are done.
