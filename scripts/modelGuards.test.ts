import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { takeModelLock } from './modelGuards.ts';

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
