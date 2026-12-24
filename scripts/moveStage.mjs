// Opens a page where every move of MOVES in src/sim/vfx.ts plays live, with any weapon, on all bodies
// side by side, to flip through with the arrow keys.
//   npm run moves:show
//   npm run moves:show -- --port 5400
// Its sliders try other times for the parts of each move. They are kept in logs/moveTimes.json of the main
// checkout, until someone puts them into moveTimes.ts.
// F8 stops the time and reports what is seen, as in the game, into logs/reports.
// It prints its address and runs until it is stopped. Reload the page after changing a move.
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { getMainCheckout } from './mainCheckout.ts';
import { serveMovePage } from './movePageServer.mjs';
import { createMoveStageAsks } from './moveStageAsks.ts';

const { values } = parseArgs({ options: { port: { type: 'string', default: '5390' } } });
const { url } = await serveMovePage('moveStagePage.mjs', {
    port: Number(values.port),
    asks: createMoveStageAsks(join(getMainCheckout(), 'logs')),
});
console.log(`Moves: ${url}`);
