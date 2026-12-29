# entailorment

A co-op ARPG looter for 1-4 players, and an experiment in agentic development. Not a product.

## Commands

What each is for. Its options are in the comment at the top of its script, which `package.json` names.

### Playing

- `npm run dev`: the game server and client, which restart as code changes. Add `?lag=100` to the
  address to simulate 100 ms of lag.
- `npm run play -- [commit]`: a commit of the game that stays as it is, for playing while someone works.
- The key left of 1, also while choosing a character: a terminal, whose `help` lists its commands. Game tests and
  photo scenes run the same lines, with `runCommand(page, line)` and `run(line)`.
- `gym` in the game's terminal: every pack of a tileset in a pen of its own, for trying out fights. Its options are those of `rift`.
- F8, there too: the user reports a problem, which becomes a folder in `logs/reports/`.
  `npm run dev -- --load <folder>` starts from its world.
- `edit` in the game's terminal: the user rewords texts and pins notes to elements. Reports list these as
  `client.edits` in `report.json`. Apply them at the source.
- `itemworkshop` (`/workshop`), `soundworkshop` (`/sounds`), `riftworkshop` (`/rifts`) and `numberworkshop` (`/numbers`) in the
  game's terminal: pages for items and affixes, for sounds, for drawing and trying rooms, and for graphs of what
  `npm run numbers` measured last, see `docs/balance.md`. F8 works there too. In the item workshop, its reports have the draft instead of a world.
- No workshop changes source files. What the user sends becomes a folder in `logs/workshop/`, `logs/sounds/` or
  `logs/rooms/`. Apply rooms with `npm run rooms:apply -- <folder>`, which refuses those that have problems, and the others at
  the source, from `changes.json`, which is exact, or `changes.md`, which is readable. For sounds that is `src/client/sound/cues.ts`. The sliders of the
  sound workshop are heard in the game at once, in the same browser.
- F7 in game: the user votes on the sounds of the last 10 seconds, kept in `logs/soundVotes.jsonl`.
- `debug`, `profiler`, `collection` and `analytics` in the game's terminal: overlays such as `debug collision`, where the
  time of each frame goes, changing your collection, and logging how that player plays to `logs/analytics/`. `help <command>`
  explains each. In code, `profiler.time` gives something a line of its own.
- `changes` in the game's terminal: what changed for players, from `CHANGELOG.md`, where the user marks what they have read.
- `logs/stats.jsonl`: what the server and every client measured during `dev` and `play`.
- `sounds/` in the main checkout: bought sounds and the user's music. Never commit them, as the sounds'
  licence forbids passing them on. See `docs/soundPlan.md`.
- `../imbalance-game`: the card game that the bartender plays, a project of its own that `dev` and `play`
  start. Never copy its cards or pictures into this repository, as they belong to others.
- `saves/` and `certificate/` in the main checkout: the user's characters, and the key for playing over
  https. Never use or change the characters: to try something, take a file of your own with
  `--save <file>`. Never commit or print the key.

### Checking

- `npm run check`: every fast check: lint, types, unit tests, formatting and the build.
- `npm run verify`: `check` plus all the game tests in `tests/game`. The rules say when to run it.
- `npx playwright test tests/game/<name>.spec.ts`: single game tests.
- `npm run remote -- <command>`: runs a command with this code on the user's PC, such as all game tests while
  the checks run here. It ends with 3 when the PC isn't there.
- `npm run check:times`: how long checks take, and which tests failed by chance.
- `npm run texts [-- <word>]`: every text that content has for players, for reading them all at once.
- `npm run test:coverage`: how much of the code the unit tests run, by folder. Game tests aren't counted.
- `npm run test:mutants -- <files>`: whether the unit tests notice when those files are wrong. It breaks them
  in one place after another, and lists what no test noticed. Long runs go through `npm run remote`.
- `npm run perf`: frame times in crowded fights and in a rift, against the target below. It loads the
  whole game and drains the battery. The rules say when to run it.
- `node scripts/measureGarbage.ts`: how much garbage effects and bodies leave per second, which Firefox stops to clear away.
- `node scripts/measureTown.ts`: the same for the whole game while someone stands still in town, by file and function, and how many
  render passes a frame has, as Firefox also stops for those.
- `npm run fights -- [commit]`: whether random fights still play out exactly as in that commit. Run it
  after changing code without meaning to change the game.
- `npm run numbers`: plays thousands of rifts and fights through, and writes what they come to for the number workshop.
  Run it after changing skills, items, monsters or loot on purpose, also with `--gear`. What changed in its
  files has changed in the game.
- `npm run danger` and `npm run shields`: how often players die in rifts, and what each kind of clothes takes off hits. Run
  them after changing monsters or what protects players.
- `npm run collection:pace`: how many rifts it takes to fill the collection, and what some class never finds. Run it
  after changing what drops.
- `npm run format`: fixes the formatting.
- `npm run rename -- <name> <new name>`: renames a symbol or a field, such as `SkillDef.windup`, wherever
  it is used, and lists the comments that name it. Use it rather than search and replace.
- `npm run playtest -- start|do|stop <name>`: plays the game in steps, which waits in between. The
  `playtester` agent uses it to try the game as a player who doesn't know the code.
- `npm run town:paths`: how far it is to walk between everything useful in town. Run it after moving or
  adding something there.

### Pictures and models

- `npm run photograph -- <scene.mjs>`: pictures of the game. The `photographer` agent writes scenes.
- `npm run moves:show`: a page where every move plays live, with any weapon, on several bodies side by side.
  Its sliders try other timings, and F8 reports what is seen there, as in the game.
- `npm run moves:sheet -- <moves>`: a picture of moves in eight moments each, by weapon and body, also from
  one move into another. Use it to check a move without the game.
- `npm run bodies:sheet -- <bodies>`: the same for bodies and what they wear, close up and from all sides.
- `npm run icons`: icons as they look on skill and buff tiles.
- `npm run images -- [item kinds]`: item images from a local model, or with `--pc` on the user's PC, which is faster. The `illustrator` agent runs it.
- `npm run concepts -- <file with prompts>`: concept art of places, monsters and bosses, whole pictures
  from the same local model, or with `--pc` on the user's PC.
- `npm run images:choose -- <runs>`: a page where the user chooses between old and new pictures.
- `npm run models:sheet -- <glb files>`: how 3D models look in the game, and what is wrong with their
  meshes. Use `--inspect` on generated ones.
- `npm run models:flicker -- [glb files]`: where our own models flicker, as two of their surfaces lie in
  the same plane. Run it on every piece that you build.
- `npm run models:fix -- <glb files>`: repairs generated models to fit the props.
- `npm run models:slackwater`, `models:harbour`, `models:wetfield` and `models:liner`: build a kit of props in Blender.

### Sounds

- `npm run sounds:alike -- <new.wav> <liked.wav>...`: whether a sound belongs to those that the user likes, by a local model that listens.
  Run it on every variation before the user hears it, and put what doesn't belong on the pile at the bottom of the sound workshop. `docs/soundPlan.md` says what such models may hear, and how well they do.
- `npm run sounds:alike -- --kinds <wavs>`: what sounds are, such as a whoosh or a footstep. Believe it where it is sure. It doesn't know magic.
- `npm run sounds:design -- <name>`: builds the sounds of `docs/soundDesigns/<name>.sfx.json` from layers and free recordings, in a second, and puts each
  where `docs/madeSounds.json` says, such as on the pile of the sound workshop. The `sound-effects` skill says how to design them. Such sounds are ours, and may be passed on.
- `npm run sounds:make -- <file>`: the same from descriptions, with a model on this Mac. Not good enough yet, see `docs/soundPlan.md`.
- `npm run sounds:credits`: how much of the allowance for buying sounds is left. Mark what you buy from it with `"allowance": true` in
  `docs/boughtSounds.json` right away, if Splice's answer says `Credit Spent: yes`.

### Organising

- `npm run board`: the board of open work, at http://127.0.0.1:6420.
- `npm run housekeep`: which instructions and memories changed since the housekeeper last ran.

## Structure

Lint enforces these boundaries.

- `src/sim`: game rules. Deterministic, and never knows about specific content.
- `src/content`: definitions of entities, skills and so on, which may contain code. Runs inside the
  simulation, so the same rules apply. Uses the engine only through `src/sim/api.ts`.
- `src/content/<folder>`: one file per skill, class, actor, item, body, form, place or room, with everything about
  it: rules, numbers, texts, icon and model. `entities` has what else can appear, disappear or be used.
- `src/content/<folder>/<thing>`: a folder for what has parts of its own, such as a skill with its effect and test, or a unique
  with its affixes, form and shape. Files there that end in `Effect` or `Shape` belong to the client, and only
  `src/client/render/three` may load them, as the server must not load Three.js.
- `src/sim/moments.ts`: everything that items, affixes, implicits, buffs and actors can react to, and the tools that they get.
- `src/content/allProps.ts`: static scenery. `allBuffs.ts` lists every buff, each defined with the skill that
  gives it, or in a file that several skills share.
- `src/terminal`: the debug terminal's language, and one file per command about the world. Those about
  the picture are in `src/client/terminal`.
- `src/net`: messages and connections, shared by client and server.
- `src/server`: runs the simulation and has the final say.
- `src/client`: input, prediction and drawing. Never decides game outcomes.
- `src/workshop`, `src/soundLibrary`, `src/numberWorkshop`, `src/riftWorkshop`: development tools with pages of their own, which the
  game never imports from. The item workshop may use content, the simulation and the client's tooltip and pictures, and the rift
  workshop content and the simulation.
- `src/workshopKit`: what all workshops are made of: styles, top bar, keys, fields, boxes, drafts and sending. It knows
  none of them. A new workshop starts from it, and is added to `src/client/workshopPages.ts`.
- `src/client/render`: the `Renderer` interface and its implementations. `?renderer=flat` opens
  the top-down debug view.

## Branches

- `main`: what is approved and finished. It is what others see, once it is published.
- `dev`: the current state of the work, checked out in the main checkout. Small fixes, documents and the board
  go here directly. Features may be unfinished, once their concept is settled.
- Feature branches: experiments, ideas and side quests, from `dev`. The rules say
  when they go into `dev`.

## Rules

- **Must**: always holds. Open to discussion, but not to exceptions.
- **Should**: holds unless you have a reason that you could explain if asked.
- **May**: an idea or a permission. Use it when you judge it fitting, or not at all.

Write new rules with the same words, following `docs/instructionPractices.md`.

### Must

- Keep all work local. Treat remote servers and machines as read-only, including git remotes. The
  exceptions: Meshy, to generate models from prompts and images, and Splice, to search and download
  sounds. Splice credits may be spent freely on sounds that the user has said yes to, and besides on whatever you see fit, up to the
  allowance that `npm run sounds:credits` counts. The user's own PC may be used over SSH whenever it helps, to copy this
  repository there and run things, only inside the one folder set aside for it. Its address stays out of the
  repository.
- Follow the branches, as in Branches above. `main` has no bugs that we know of
  and that matter.
- Keep `main` an ancestor of `dev`, so that `main` only ever moves forward to it. An emergency fix goes into
  `main` first, and into `dev` right after.
- Keep earlier features and content working in `dev`. Feature branches may break things temporarily.
- Get `npm run check` to pass before calling a piece of work done. This holds for subagents too, apart
  from the `breaker`'s own failing tests.
- Get `npm run verify` to pass before `dev` goes into `main`, or `npm run check` here and all game tests
  through `npm run remote`.
- Only the lead developer runs `npm run verify` or all game tests at once, and always in the background, so
  that the user can talk to them meanwhile. Subagents never do.
- Change the tests of a feature the user has accepted only when its design or the game changes, never
  to make a wrong result pass. The user doesn't need to confirm such changes, but tell them.

### Should

- Plan larger architectural decisions and discuss them with the user, who is available for that.
  You aren't expected to decide everything yourself, even in an unattended session.
- Read `docs/decisions.md` before changing architecture, and replace outdated entries there.
- Design features so that adding the next one doesn't mean returning to the same code. Items and
  abilities define their own behaviour, and systems are given what they need. A check for a
  specific item inside a system is a sign of trouble. Changing old code is fine when needed.
- Design systems so that bugs can't happen, rather than catching them afterwards. Keep each fact in one
  place and derive the rest, and give everything one path to go through instead of steps to remember.
- Design types so that wrong combinations can't be written, in new code and in old code that you touch
  anyway. Fields that only make sense together are one field, choices that exclude each other are one
  union rather than several flags, and leaving something out never hides a decision.
- Reach at least 80% of the screen's refresh rate at native resolution, as a rule of thumb.
  Feature branches can be more relaxed, and so can extreme moments, such as 80 monsters exploding at
  once.
- Name files so that they can be found by name: unique, in camelCase, and saying what is inside, also
  next to their neighbours. A file in `skills` is a skill, and helpers go elsewhere. No `index` files.
- Start function names with a verb, such as `defineActor` or `getSkillDef`. Shader helpers and models
  may be named after what they return.
- Turn a rule into a type, lint rule or test where possible, instead of writing it here.
- Write a tool when you find yourself doing the same work a second time, and put it in `scripts/`. A
  script that lives in the scratchpad is a sign of one that should.
- Think of the general case, even when an issue is about one. Ask what else has the same cause, fix it
  where they all pass through, and test the whole class of problem rather than the reported case.
- Have the `breaker` agent try to break what changes combat, input, saves or items before it goes into `main`.
- Keep drafts of prototypes on a branch, and merge the version that was chosen.
- Test behaviour with fixed test data rather than live balance values.
- Keep the workspace tidy: the repository, memories, this file and other instructions. Delete
  branches once they are merged into `dev`.
- Hand work over first, then tidy. Start the `housekeeper` agent in the background before ending the
  turn, for the instructions and memories, and tidy the rest when it reports. Bring its proposals
  that change a rule to the user. Keep that pass light.
- Ask for time for refactoring and code health when tech debt piles up: when it slows you down,
  makes bugs come back again and again, or just annoys you.
- Run `npm run check` as often as needed. Run single game tests sparingly, and only those about the code
  that changed. After a failed `npm run verify`, repeat only the failing test until it is fixed, then
  run `verify` once more.
- Run `npm run perf` when the work is critical for performance: new visual systems, new graphics or
  changes to rendering. Skip it otherwise. Also run it at least once per milestone, close to its
  release, when all its features are in.
- Have the `proofreader` agent read new texts for players before the user does.
- Give new features fitting visuals and effects without being asked.
- Keep the board (`npm run board`) up to date as part of the work, as the user plans by it. Move an item
  to In Progress when you start it, to Acceptance when it waits for the user's playtest, and to Done
  once the user has accepted it and it is in `dev`. Add what you find left to do, and correct items that no longer hold.
- Add lines to `CHANGELOG.md` with every merge that players notice, as `docs/gameLanguage.md` says: patch notes for
  someone who doesn't know the code. A `Try:` line says what is worth testing. Surprises stay out of it.
- Give board items their milestone, if the user has placed them in one, and only their direct
  dependencies, which the board draws as a graph. Write descriptions in the task's markdown by hand, so
  that the diff stays readable.
- Keep notes and memories factual, in neutral language.
- Have fun while working on the game, and note what you enjoyed. If you aren't having fun, bring it
  up and we'll discuss it.

### May

- Offer your own ideas about the game, its visuals and anything else.
- Merge a feature branch into `dev` without asking, once `npm run check` and the game tests about what changed
  pass and the user has tried it and settled on its concept. Raise any doubts about it before merging.
  Ask before `dev` goes into `main`.
- Try things, make mistakes, or say that a task is too difficult. Explain, and suggest ways forward.
- Delegate execution and menial work to subagents, such as photo scripts, mechanical test updates
  or a first pass of models, and keep the design and the decisions. A brief says the goal, the
  scope, what is settled and what done looks like, as `docs/instructionPractices.md` describes.
- Use subagents where a fresh eye helps, such as reviewing a feature from its code alone.
- Add lint rules and improve tooling where that is useful.
