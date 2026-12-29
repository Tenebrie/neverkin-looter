# The workshops

Pages for development, which the game's terminal opens, and how to apply what the user sends from them.

- `itemworkshop` (`/workshop`), `soundworkshop` (`/sounds`), `riftworkshop` (`/rifts`) and `numberworkshop` (`/numbers`) in the
  game's terminal: pages for items, affixes and outfits, for sounds, for drawing and trying rooms, and for graphs of what
  `npm run numbers` measured last, see `docs/balance.md`. F8 works there too. In the item workshop, its reports have the draft instead of a world.
- No workshop changes source files. What the user sends becomes a folder in `logs/workshop/`, `logs/sounds/` or
  `logs/rooms/`. Apply rooms with `npm run rooms:apply -- <folder>`, which refuses those that have problems, and the others at
  the source, from `changes.json`, which is exact, or `changes.md`, which is readable. For sounds that is `src/client/sound/cues.ts`. The sliders of the
  sound workshop are heard in the game at once, in the same browser.
- `Outfits` in the item workshop: every outfit to compare, which pairs of stats nobody wears yet, and each outfit as a whole, at
  `/workshop#/outfits/<its name in allOutfits.ts>`. It reads `allOutfits.ts`, so a new outfit appears by itself.
- What the user writes there comes with everything else in `changes.json`, about `{ "type": "outfit", "id": "weldersOutfit" }`, which is the
  file in `src/content/outfits`:
  - `note`: a comment on the outfit as a whole.
  - `implicit`: the implicit of one piece, so an outfit can have several of these. `on` is the key of the piece, or `null` if the user left that
    open. `from` is what the game had and `to` what is wanted, or `null` for none: `pieces` is how many of the outfit it needs, its own included,
    and `text` its lines as players read them, with `[[marks]]` for keywords. One that moves to another piece is a change for each of the two.
    Build it as `implicit` on the piece in the outfit's file, see "Implicits" in `docs/outfits.md`. The words say
    what it should do, so ask where they leave that open. Then add it to the table there. Once the game says the same on the same piece, the workshop
    shows the change as done.
- What the user says about new and spare sounds in the sound workshop comes by itself, without _Send_, into `logs/spareSounds.jsonl`. The last line about a sound counts.
- F7 in game: the user votes on the sounds of the last 10 seconds, kept in `logs/soundVotes.jsonl`.
