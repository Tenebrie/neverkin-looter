import { content } from '../content/gameContent.ts';
import { DEFAULT_PORT } from '../net/protocol.ts';
import { forgetTransientStates } from '../sim/affixes.ts';
import { getHighestLevel } from '../sim/levels.ts';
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

// Another port than the usual, such as for `npm run play` next to `npm run dev`.
const portAt = process.argv.indexOf('--port');
const port = portAt === -1 ? DEFAULT_PORT : Number(process.argv[portAt + 1]);
if (!Number.isInteger(port)) throw new Error('--port needs a number');

/** The level given after an option, or 1. */
function readLevel(option: string, highest: number): number {
    const at = process.argv.indexOf(option);
    const level = at === -1 ? 1 : Number(process.argv[at + 1]);
    if (!Number.isInteger(level) || level < 1 || level > highest)
        throw new Error(`${option} needs a level from 1 to ${highest}`);
    return level;
}
// Rifts up to this level are open from the start.
const riftLevel = readLevel('--rift-level', content.rift.levels.highest);
// The level that new players start at.
const playerLevel = readLevel('--level', getHighestLevel(content.levels));
const played = {
    ...content,
    rift: { ...content.rift, levels: { ...content.rift.levels, open: riftLevel } },
    levels: { ...content.levels, start: playerLevel },
};

const stats = createStatsLog('logs/stats.jsonl');
const monitor = { ...stats, ...createReportLog('logs/reports', stats.note) };
const game = createGame(played, 'player', Date.now, {}, monitor, saved);
const running = await serve(game, host, port, stats);
console.log(`Game server listening on ${host}:${running.port}`);
if (load !== undefined) console.log(`Everyone who joins takes over a player from ${load}`);
if (riftLevel > 1) console.log(`Rifts are open up to level ${riftLevel}`);
if (playerLevel > 1) console.log(`New players start at level ${playerLevel}`);
