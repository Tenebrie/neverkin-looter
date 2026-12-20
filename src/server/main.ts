import { content } from '../content/index.ts';
import { DEFAULT_PORT } from '../net/protocol.ts';
import { createGame } from './game.ts';
import { createStatsLog } from './stats-log.ts';
import { serve } from './websocket.ts';

// Only this computer can join unless asked otherwise.
const host = process.argv.includes('--host') ? '0.0.0.0' : 'localhost';
const stats = createStatsLog('logs/stats.jsonl');
const game = createGame(content, 'player', Date.now, {}, stats);
const { port } = await serve(game, host, DEFAULT_PORT, stats);
console.log(`Game server listening on ${host}:${port}`);
