# The workshops

Pages for development, which the game's terminal opens, and how to apply what the user sends from them.

- `itemworkshop` (`/workshop`), `soundworkshop` (`/sounds`), `riftworkshop` (`/rifts`) and `numberworkshop` (`/numbers`) in the
  game's terminal: pages for items and affixes, for sounds, for drawing and trying rooms, and for graphs of what
  `npm run numbers` measured last, see `docs/balance.md`. F8 works there too. In the item workshop, its reports have the draft instead of a world.
- No workshop changes source files. What the user sends becomes a folder in `logs/workshop/`, `logs/sounds/` or
  `logs/rooms/`. Apply rooms with `npm run rooms:apply -- <folder>`, which refuses those that have problems, and the others at
  the source, from `changes.json`, which is exact, or `changes.md`, which is readable. For sounds that is `src/client/sound/cues.ts`. The sliders of the
  sound workshop are heard in the game at once, in the same browser.
- What the user says about new and spare sounds in the sound workshop comes by itself, without _Send_, into `logs/spareSounds.jsonl`. The last line about a sound counts.
- F7 in game: the user votes on the sounds of the last 10 seconds, kept in `logs/soundVotes.jsonl`.
