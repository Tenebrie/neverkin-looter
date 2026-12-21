// How long `npm run check` and `npm run verify` take on this machine: each step's median over the
// latest passing runs, next to the runs before those, so that a slow creep shows. Reads the history
// in logs/checks.jsonl.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readHistory, summarizeTrend } from './checkHistory.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HISTORY = join(root, 'logs/checks.jsonl');

const history = existsSync(HISTORY) ? readHistory(readFileSync(HISTORY, 'utf8')) : [];
for (const line of summarizeTrend(history)) console.log(line);
