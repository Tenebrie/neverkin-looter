// Keeps local models from taking the machine down: one model run at a time. Two models loading at once
// once ran a 48 GB Mac out of memory and rebooted it.
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getMainCheckout } from './mainCheckout.ts';

/**
 * Takes the lock that only one model run holds at a time: a file with the holder's pid. A lock
 * whose process is gone is stale and taken over. Returns a function that gives the lock back, or
 * throws when a live process holds it.
 */
export function takeModelLock(
    path: string,
    pid: number,
    isAlive: (pid: number) => boolean,
): () => void {
    for (;;) {
        try {
            writeFileSync(path, `${pid}\n`, { flag: 'wx' });
            return () => {
                if (readHolder(path) === pid) rmSync(path, { force: true });
            };
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        }
        const holder = readHolder(path);
        if (holder !== undefined && isAlive(holder)) {
            throw new Error(
                `Another model run (pid ${holder}) is using the image model. Only one runs at a time, so that they don't run out of memory together. If it is gone, delete ${path}.`,
            );
        }
        rmSync(path, { force: true });
    }
}

/**
 * Holds a lock in `models/` of the main checkout until this process ends, so that runs from every worktree
 * know of each other. Ends the process when another run has it.
 */
export function holdModelLock(file: string): void {
    try {
        const path = join(getMainCheckout(), 'models', file);
        process.on('exit', takeModelLock(path, process.pid, isProcessAlive));
    } catch (error) {
        console.error((error as Error).message);
        process.exit(2);
    }
}

/** Whether a process is running, for `takeModelLock`. */
export function isProcessAlive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        // EPERM: it runs, as another user.
        return (error as NodeJS.ErrnoException).code === 'EPERM';
    }
}

function readHolder(path: string): number | undefined {
    try {
        const pid = Number(readFileSync(path, 'utf8').trim());
        return Number.isInteger(pid) && pid > 0 ? pid : undefined;
    } catch {
        return undefined;
    }
}
