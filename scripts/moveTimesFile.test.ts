import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createMoveTimesFile, parseTriedTimes } from './moveTimesFile.ts';

const thrust = { raise: 0.2, hold: 0.1, strike: 0.1, recover: 0.4 };

it('keeps what was tried, and starts with nothing', () => {
    const folder = mkdtempSync(join(tmpdir(), 'times-'));
    try {
        const path = join(folder, 'logs/moveTimes.json');
        const file = createMoveTimesFile(path);
        expect(file.read()).toEqual({});
        file.write({ thrust });
        expect(createMoveTimesFile(path).read()).toEqual({ thrust });
        writeFileSync(path, '{oh');
        expect(file.read()).toEqual({});
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
});

it.each([
    ['another move', { moonwalk: thrust }],
    ['a part that is missing', { thrust: { raise: 1 } }],
    ['a time that is none', { thrust: { ...thrust, hold: -1 } }],
    ['a move without times', { thrust: null }],
    ['a list', []],
])('takes nothing with %s', (_case, tried) => {
    expect(parseTriedTimes(JSON.stringify(tried))).toBeUndefined();
});
