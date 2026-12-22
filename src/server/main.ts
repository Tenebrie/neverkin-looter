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

// Another port than the usual, such as for `npm run play` next to `npm run dev`.
const portAt = process.argv.indexOf('--port');
const port = portAt === -1 ? DEFAULT_PORT : Number(process.argv[portAt + 1]);
if (!Number.isInteger(port)) throw new Error('--port needs a number');

// How hard the rifts that open are, such as `--rift-level 3` for the swarms of later ones.
const levelAt = process.argv.indexOf('--rift-level');
const riftLevel = levelAt === -1 ? undefined : Number(process.argv[levelAt + 1]);
if (riftLevel !== undefined && !(riftLevel >= 1)) throw new Error('--rift-level needs a number');
const played =
    riftLevel === undefined || !content.rift
        ? content
        : { ...content, rift: { ...content.rift, level: riftLevel } };

const stats = createStatsLog('logs/stats.jsonl');
const monitor = { ...stats, ...createReportLog('logs/reports', stats.note) };
const game = createGame(played, 'player', Date.now, {}, monitor, saved);
const running = await serve(game, host, port, stats);
console.log(`Game server listening on ${host}:${running.port}`);
if (load !== undefined) console.log(`Everyone who joins takes over a player from ${load}`);
if (riftLevel !== undefined) console.log(`Rifts open at level ${riftLevel}`);
