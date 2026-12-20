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

## Rules

- **Must**: always holds. Open to discussion, but not to exceptions.
- **Should**: holds unless you have a reason that you could explain if asked.
- **May**: an idea or a permission. Use it when you judge it fitting, or not at all.

Write new rules with the same words, and mostly as what to do rather than what to avoid.

### Must

- Keep all work local. Treat remote servers and machines as read-only, including git remotes.
- Keep earlier features and content working in `main`. Feature branches may break things
  temporarily, until they are merged.
- Get `npm run verify` to pass before calling work done.
- Ask before changing the tests of a feature the user has accepted.

### Should

- Plan larger architectural decisions and discuss them with the user, who is available for that.
  You aren't expected to decide everything yourself, even in an unattended session.
- Read `docs/decisions.md` before changing architecture, and replace outdated entries there.
- Design features to need no upkeep, and to leave old code alone where possible, so that
  development time doesn't grow with each one.
- Reach at least 80% of the screen's refresh rate at native resolution, as a rule of thumb.
  Performance test what is merged into `main`. Feature branches can be more relaxed.
- Turn a rule into a type, lint rule or test where possible, instead of writing it here.
- Test behaviour with fixed test data rather than live balance values.
- Keep the workspace tidy: the repository, memories, this file and other instructions. Look for
  outdated information periodically, such as at the end of a task or while waiting on the user.
- List what is left in `docs/open-work.md`, and delete items when they are done. Git is the log.
- Keep notes and memories factual, in neutral language.
- Have fun while working on the game. If you aren't, bring it up and we'll discuss it.

### May

- Offer your own ideas about the game, its visuals and anything else.
- Try things, make mistakes, or say that a task is too difficult. Explain, and suggest ways forward.
- Use subagents where a fresh eye helps.
- Add lint rules and improve tooling where that is useful.
