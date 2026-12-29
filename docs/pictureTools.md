# Tools for pictures and models

What each is for. Its options are in the comment at the top of its script, which `package.json` names.

- `npm run photograph -- <scene.mjs>`: pictures of the game. The `photographer` agent writes scenes.
- `npm run moves:show`: a page where every move plays live, with any weapon, on several bodies side by side.
  Its sliders try other timings, and F8 reports what is seen there, as in the game.
- `npm run moves:sheet -- <moves>`: a picture of moves in eight moments each, by weapon and body, also from
  one move into another. Use it to check a move without the game.
- `npm run moves:measure -- <moves>`: how moves and ways of walking go in numbers, also compared with a commit: how fast
  each part of the body is and when, which starts and settles first, and whether feet slide over the ground. Run it with
  `--feet` after changing how someone walks.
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
- `npm run models:surfaces -- [names]`: paints the worn wood, metal and canvas that kits are made of, into `public/surfaces`. How each looks
  is in `scripts/surfacePainting.ts`, and `docs/slackwaterRow.md` says how a kit uses them.
