import { setImmediate } from 'node:timers/promises';
import { createErrorLog } from './errorLog.ts';
import type { Game, Monitor } from './game.ts';
import { createPace } from './tickPace.ts';

const CHECK_MS = 4;

/**
 * Runs a game in real time until it is told to stop. With another clock than the computer's, in milliseconds, it
 * goes as fast as that one does, or stands still. `getMonitor` says who measures it now, if anyone.
 */
export function keepTicking(
    game: Pick<Game, 'tick' | 'skip' | 'speed'>,
    getMonitor: () => Monitor | undefined = () => undefined,
    readClock = () => performance.now(),
): { stop(): void } {
    const logError = createErrorLog();
    const pace = createPace();
    let busy = false;
    const runDueTicks = async () => {
        busy = true;
        const watcher = getMonitor();
        watcher?.record('ticksDue', pace.due);
        while (pace.take()) {
            const start = performance.now();
            try {
                await game.tick(pace.due);
            } catch (error) {
                // The game reports what goes wrong in it, so this is what even that couldn't handle.
                logError('A tick failed:', error);
            }
            watcher?.record('tickMs', performance.now() - start);
            // Let waiting inputs in, so that each tick can use its own.
            if (pace.due > 0) await setImmediate();
        }
        busy = false;
    };
    let last = readClock();
    const timer = setInterval(() => {
        const now = readClock();
        const skipped = pace.pass(((now - last) / 1000) * game.speed);
        last = now;
        if (skipped > 0) {
            game.skip(skipped);
            getMonitor()?.record('ticksSkipped', skipped);
        }
        if (!busy && pace.due > 0) void runDueTicks();
    }, CHECK_MS);
    return { stop: () => clearInterval(timer) };
}
