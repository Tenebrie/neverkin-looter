# entailorment

A co-op ARPG looter for 1-4 players, and an experiment in agentic development. Not a product.

## Commands

- `npm run dev`: run the game server and client. Add `?lag=100` to the address to
  simulate 100 ms of lag. `npm run dev -- --host` lets others on the network join.
  `-- --rift-level 3` has rifts open up to level 3 from the start, and `-- --level 3` starts new
  players at level 3.
- `npm run play -- [commit]`: plays the last commit of this branch, or the one named, at
  http://localhost:3100, beside `npm run dev`. Nothing restarts or reloads when code changes, so it
  suits playing while someone works. Takes `--host`, `--load`, `--rift-level` and `--level` as `dev`
  does. With `--host`, others join over https, which WebGPU needs, at the one port 3100. The
  certificate is signed by this computer, so their browser warns once. It is in `certificate/` of the
  main checkout: never commit or print its key.
- The key left of 1 in game: a terminal, in `dev` and `play` only. The world waits while it
  is open. `help` lists its commands, such as `spawn swarmRat rare`, `rift 2`, `tune light.lamps 1.2`
  and, in `play`, `branch <name>` and `reload`, which gets the latest commit of what is being played.
  Game tests and photo scenes run the same lines, with `runCommand(page, line)` and `run(line)`.
- F9 in game, or `?hitboxes` in the address: the areas where a click picks each enemy.
- `edit` in the game's terminal: edit mode, in which the user rewords texts and pins notes to elements.
  Every F8 report lists the edits as `client.edits` in `report.json`, with the old text, the new one and
  where it was. Apply them at the source, after which `edit --clear` empties the list.
- F8 in game: the user reports a problem. It becomes a folder in `logs/reports/` with a screenshot,
  the note, client info, the last seconds of events and `world.json`. `npm run dev -- --load <folder>`
  starts from that world, and whoever joins first takes over the reporter's character.
- `logs/stats.jsonl`: written while `dev` or `play` runs. What the server and every client measured,
  such as ping, frame times, corrections and input gaps.
- `saves/` in the main checkout: `play.json` and `dev.json`, where `npm run play` and `npm run dev` save
  by themselves, in whatever worktree they run. In the game's terminal, `save <name>` and
  `load <name>` keep and bring back copies, and `reset` starts over. These are the user's
  characters, so never use or change them: to try something, take a file of your own with
  `--save <file>`. `--load` saves nothing.
- `npm run check`: every fast check (types, lint, formatting, unit tests, build).
- `npm run verify`: `check` plus the game tests in `tests/game`, about a minute. Both warn when a
  step or test file gets much slower than usual.
- `npm run check:times`: how long each step of `check` and `verify` usually takes, now and before.
- `npm run perf`: frame times in crowded fights and in a rift, against the target below. Add `-- --webgpu` for
  WebGPU, `-- --only sapflow` for a single scene, `-- --only town` for the quiet town, or `-- --class hexdealer` for another class. It refuses to run while someone is playing, because both would
  slow down. It loads the whole game and drains the battery, so run it when needed, not every turn.
- `npm run format`: fix formatting
- `npm run photograph -- <scene.mjs>`: pictures of the game as a scene file describes, in
  `logs/photos`. The `photographer` agent writes scenes and runs it.
- `npm run icons -- [skill or buff names, or SVG paths]`: icons on skill-bar and buff tiles, in
  `logs/icons.png`. Without names, every skill and buff.
- `npm run images -- [item kinds] [--style …] [--seeds 4] [--first-seed 1] [--size 768]`: item
  images from a local model, in the styles of `scripts/imageStyles.ts`, with cut-outs and a `sheet.png`
  in `logs/images`. Black images are drawn again with new seeds. `-- --keep logs/images/<run>
<kind>-<seed>` copies a chosen cut-out into the game, and prints the `style`, `seed` and `size` to
  add to the item's `image`. `-- --refinish [kinds]` redoes the trimming of the kept pictures,
  without a model.
- `npm run models:sheet -- <glb files or folders> [--out logs/models/sheet.png]`: 3D models as
  delivered and shaded like the game's props, lit like the town, from the game's camera angle.
  `--inspect` gives each model a sheet of its own in `logs/models/inspect`, from all sides and below,
  shaded and as a wireframe, to catch what generated models get wrong off-angle. Both print a mesh
  report with a verdict (loose pieces, holes, faces inside out, slivers, the bottom's height) and
  write it as JSON next to the sheet.
- `npm run models:fix -- <glb files or folders> [--triangles 1500] [--out logs/models/fixed]`: generated
  models repaired in Blender to fit the props: loose bits gone, one colour per face, simplified, standing
  on y = 0. Inspects them as `models:sheet -- --inspect` does, and prints each verdict before and after.
- `npm run models:slackwater` and `npm run models:harbour`: build a kit in Blender, one GLB per piece in
  `public/models/slackwater` or `harbour`, see `scripts/buildKit.py`. `-- <names>` builds only those.
- `npm run town:paths`: how far it is to walk between everything useful in town, and what stands in the
  way. Run it after moving or adding something there.
- `npm run board`: the Backlog.md board of open work, at http://127.0.0.1:6420.
- `npm run housekeep`: which instructions and memories changed since the housekeeper last ran.

## Structure

Lint enforces these boundaries.

- `src/sim`: game rules. Deterministic, and never knows about specific content.
- `src/content`: definitions of entities, skills and so on, which may contain code. Runs inside the
  simulation, so the same rules apply. Uses the engine only through `src/sim/api.ts`.
- `src/content/skills`: one file per skill, with its rules, numbers, texts, icon, theme and vfx.
- `src/content/actors`: one file per player, monster or other character, also with its model.
- `src/content/entities`: one file for everything else that can appear, disappear or be used, such as
  the riftstone and portals.
- `src/content/items`: one file per kind of item, with its rules, numbers, icon and worn model.
- `src/content/bodies`: one file per body, which decides what its owner can wear.
- `src/content/allProps.ts`: static scenery.
- `src/content/tilesets`: one file per place that rifts can be, with its walls, ground and props.
- `src/content/allBuffs.ts`: lists every buff. Each is defined in the file of the skill that gives it, or in
  a file that several skills share, such as `tarotCards.ts`.
- `src/terminal`: the debug terminal's language, and one file per command about the world. Those about
  the picture are in `src/client/terminal`.
- `src/net`: messages and connections, shared by client and server.
- `src/server`: runs the simulation and has the final say.
- `src/client`: input, prediction and drawing. Never decides game outcomes.
- `src/client/render`: the `Renderer` interface and its implementations. `?renderer=flat` opens
  the top-down debug view.

## Rules

- **Must**: always holds. Open to discussion, but not to exceptions.
- **Should**: holds unless you have a reason that you could explain if asked.
- **May**: an idea or a permission. Use it when you judge it fitting, or not at all.

Write new rules with the same words, following `docs/instructionPractices.md`.

### Must

- Keep all work local. Treat remote servers and machines as read-only, including git remotes. The
  exceptions: Meshy, to generate models from prompts and images, and Splice, to search and download
  sounds. Splice credits may be spent freely.
- Keep earlier features and content working in `main`. Feature branches may break things
  temporarily, until they are merged.
- Get `npm run verify` to pass before calling work done.
- Change the tests of a feature the user has accepted only when its design or the game changes, never
  to make a wrong result pass. The user doesn't need to confirm such changes, but tell them.

### Should

- Plan larger architectural decisions and discuss them with the user, who is available for that.
  You aren't expected to decide everything yourself, even in an unattended session.
- Read `docs/decisions.md` before changing architecture, and replace outdated entries there.
- Design features so that adding the next one doesn't mean returning to the same code. Items and
  abilities define their own behaviour, and systems are given what they need. A check for a
  specific item inside a system is a sign of trouble. Changing old code is fine when needed.
- Reach at least 80% of the screen's refresh rate at native resolution, as a rule of thumb.
  Performance test what is merged into `main`. Feature branches can be more relaxed, and so can
  extreme moments, such as 80 monsters exploding at once.
- Name files so that they can be found by name: unique, in camelCase, and saying what is inside, also
  next to their neighbours. A file in `skills` is a skill, and helpers go elsewhere. No `index` files.
- Start function names with a verb, such as `defineActor` or `getSkillDef`. Shader helpers and models
  may be named after what they return.
- Turn a rule into a type, lint rule or test where possible, instead of writing it here.
- Write a tool when you find yourself doing the same work a second time, and put it in `scripts/`. A
  script that lives in the scratchpad is a sign of one that should.
- Think of the general case, even when an issue is about one. Ask what else has the same cause, fix it
  where they all pass through, and test the whole class of problem rather than the reported case.
- Have the `breaker` agent try to break what changes combat, input, saves or items before it is merged.
- Keep drafts of prototypes on a branch, and merge the version that was chosen.
- Test behaviour with fixed test data rather than live balance values.
- Keep the workspace tidy: the repository, memories, this file and other instructions. Delete
  branches once they are merged into `main`.
- Hand work over first, then tidy. Start the `housekeeper` agent in the background before ending the
  turn, for the instructions and memories, and tidy the rest when it reports. Bring its proposals
  that change a rule to the user. Keep that pass light.
- Ask for time for refactoring and code health when tech debt piles up: when it slows you down,
  makes bugs come back again and again, or just annoys you.
- Be mindful of how long checks take. Work with `npm run check` and single test files, as often as
  needed. Run `npm run verify` once before handing work over, and once more after a fix. While
  fixing a slow check, repeat only the failing case, then recheck the rest.
- Give new features fitting visuals and effects without being asked.
- List what is left on the board (`npm run board`). Move an item to Acceptance when it waits for the
  user's playtest, and to Done once it is merged into `main`. Write descriptions in the task's
  markdown by hand, so that the diff stays readable.
- Keep notes and memories factual, in neutral language.
- Have fun while working on the game, and note what you enjoyed. If you aren't having fun, bring it
  up and we'll discuss it.

### May

- Offer your own ideas about the game, its visuals and anything else.
- Merge a feature branch into `main` without asking, once `npm run verify` and `npm run perf` pass
  and the user has accepted the feature in play or not asked for corrections. Raise any doubts
  about it before merging.
- Try things, make mistakes, or say that a task is too difficult. Explain, and suggest ways forward.
- Delegate execution and menial work to subagents, such as photo scripts, mechanical test updates
  or a first pass of models, and keep the design and the decisions. A brief says the goal, the
  scope, what is settled and what done looks like, as `docs/instructionPractices.md` describes.
- Use subagents where a fresh eye helps, such as reviewing a feature from its code alone.
- Add lint rules and improve tooling where that is useful.
