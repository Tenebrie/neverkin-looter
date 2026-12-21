// Keeps local models from taking the machine down: one model run at a time, and none without the
// memory it needs. Two models loading at once once ran a 48 GB Mac out of memory and rebooted it.
import { readFileSync, rmSync, writeFileSync } from 'node:fs';

const GB = 2 ** 30;

/**
 * The memory that macOS can give a new process without swapping, from the output of `vm_stat`: its
 * free and inactive pages. Inactive pages hold files read earlier, and are given up first. `vm_stat`
 * leaves the speculative pages out of its free ones, though they are free pages holding read-ahead,
 * so they count too.
 */
export function getFreeMemory(vmStat: string): number {
    const pageSize = Number(/page size of (\d+) bytes/.exec(vmStat)?.[1]);
    const pages = (name: string) =>
        Number(new RegExp(`^Pages ${name}:\\s+(\\d+)`, 'm').exec(vmStat)?.[1]);
    const free = pageSize * (pages('free') + pages('speculative') + pages('inactive'));
    if (!Number.isFinite(free)) throw new Error('Could not read free memory from vm_stat.');
    return free;
}

/** Why a model needing this many GB shouldn't load now, or nothing when it may. */
export function checkMemory(neededGb: number, freeBytes: number): string | undefined {
    const free = freeBytes / GB;
    if (free >= neededGb) return undefined;
    return `The model needs about ${neededGb} GB of free memory, and ${free.toFixed(1)} GB is free. Close something, or wait for other models to finish.`;
}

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
