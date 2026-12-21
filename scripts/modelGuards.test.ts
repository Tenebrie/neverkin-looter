import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkMemory, getFreeMemory, takeModelLock } from './modelGuards.ts';

/** The top of what `vm_stat` prints, with 16 KB pages. */
const VM_STAT = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                                   500000.
Pages active:                                1163994.
Pages inactive:                               250000.
Pages speculative:                            289244.
Pages throttled:                                   0.
Pages wired down:                             185498.
`;

describe('getFreeMemory', () => {
    it('counts free, speculative and inactive pages', () => {
        expect(getFreeMemory(VM_STAT)).toBe((500000 + 289244 + 250000) * 16384);
    });

    it('refuses output it cannot read', () => {
        expect(() => getFreeMemory('nothing here')).toThrow('Could not read free memory');
    });
});

describe('checkMemory', () => {
    it('lets a model load with enough free memory, and says what is lacking otherwise', () => {
        expect(checkMemory(14, 16 * 2 ** 30)).toBeUndefined();
        expect(checkMemory(26, 11.5 * 2 ** 30)).toMatch(/needs about 26 GB .* 11\.5 GB is free/);
    });
});

describe('takeModelLock', () => {
    let folder: string;
    let lock: string;
    beforeEach(() => {
        folder = mkdtempSync(join(tmpdir(), 'entailorment-lock-'));
        lock = join(folder, 'modelRun.lock');
    });
    afterEach(() => rmSync(folder, { recursive: true, force: true }));

    it('holds the lock until given back', () => {
        const release = takeModelLock(lock, 100, () => true);
        expect(readFileSync(lock, 'utf8')).toBe('100\n');
        expect(() => takeModelLock(lock, 200, () => true)).toThrow('pid 100');
        release();
        expect(existsSync(lock)).toBe(false);
        takeModelLock(lock, 200, () => true);
        expect(readFileSync(lock, 'utf8')).toBe('200\n');
    });

    it('takes over a lock whose process is gone', () => {
        writeFileSync(lock, '100\n');
        takeModelLock(lock, 200, (pid) => pid !== 100);
        expect(readFileSync(lock, 'utf8')).toBe('200\n');
    });

    it("doesn't remove a lock that another run took over", () => {
        const release = takeModelLock(lock, 100, () => true);
        writeFileSync(lock, '200\n');
        release();
        expect(readFileSync(lock, 'utf8')).toBe('200\n');
    });
});
