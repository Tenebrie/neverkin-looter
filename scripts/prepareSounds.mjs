// Makes the bought sounds ready for the game: `sounds/raw` of the main checkout to `public/sounds` of
// this worktree, both of which git ignores. `npm run dev` and `npm run play` do this by themselves.
// Without raw files, it does nothing and the game is silent. See `soundFolder.ts`.
import { prepareGameSounds } from './soundFolder.ts';

prepareGameSounds();
