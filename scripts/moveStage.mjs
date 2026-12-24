// Opens a page where every move of MOVES in src/sim/vfx.ts plays live, with any weapon, on all bodies
// side by side, to flip through with the arrow keys.
//   npm run moves:show
//   npm run moves:show -- --port 5400
// It prints its address and runs until it is stopped. Reload the page after changing a move.
import { parseArgs } from 'node:util';
import { serveMovePage } from './movePageServer.mjs';

const { values } = parseArgs({ options: { port: { type: 'string', default: '5390' } } });
const { url } = await serveMovePage('moveStagePage.mjs', { port: Number(values.port) });
console.log(`Moves: ${url}`);
