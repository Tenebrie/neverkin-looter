import { content } from '../content/gameContent.ts';
import { DEFAULT_PORT } from '../net/protocol.ts';
import { forgetTransientStates } from '../sim/affixes.ts';
import { createGame } from './game.ts';
import { createReportLog, loadReportedWorld } from './reportLog.ts';
import { createStatsLog } from './statsLog.ts';
import { serve } from './webSocketServer.ts';

// Only this computer can join unless asked otherwise.
const host = process.argv.includes('--host') ? '0.0.0.0' : 'localhost';
// A reported world to play again, given as its folder or its world.json.
const loadAt = process.argv.indexOf('--load');
const load = loadAt === -1 ? undefined : process.argv[loadAt + 1];
if (loadAt !== -1 && load === undefined)
    throw new Error('--load needs a report folder or world.json');
const saved = load === undefined ? undefined : loadReportedWorld(load);
if (saved) forgetTransientStates(content, saved);

const stats = createStatsLog('logs/stats.jsonl');
const monitor = { ...stats, ...createReportLog('logs/reports', stats.note) };
const game = createGame(content, 'player', Date.now, {}, monitor, saved);
const { port } = await serve(game, host, DEFAULT_PORT, stats);
console.log(`Game server listening on ${host}:${port}`);
if (load !== undefined) console.log(`Everyone who joins takes over a player from ${load}`);
