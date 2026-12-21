import { createWriteStream, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createMeter } from '../net/meter.ts';
import type { Monitor } from './game.ts';

const WRITE_MS = 5000;

export interface StatsLog extends Monitor {
    /** Adds a line of its own, such as a marker to find the measurements around something. */
    note: (entry: object) => void;
}

/** Appends measurements from the server and all clients to a file, one JSON object per line. */
export function createStatsLog(path: string): StatsLog {
    mkdirSync(dirname(path), { recursive: true });
    const file = createWriteStream(path, { flags: 'a' });
    file.on('error', (error) => console.warn('Could not write stats:', error.message));
    const write = (entry: object) =>
        file.write(`${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);

    const meter = createMeter();
    setInterval(() => {
        const server = meter.take();
        if (Object.keys(server).length > 0) write({ server });
    }, WRITE_MS).unref();

    return {
        record: (name, value) => meter.record(name, value),
        report: (player, stats) => write({ player, client: stats }),
        note: (entry) => write(entry),
    };
}
