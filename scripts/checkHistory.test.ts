import { describe, expect, it } from 'vitest';
import type { CheckRun } from './checkHistory.ts';
import {
    findSlowdowns,
    getMedian,
    getPlaywrightTimes,
    getUsualTimes,
    getVitestTimes,
    listFlaky,
    listSlowest,
    readHistory,
    summarizeTrend,
} from './checkHistory.ts';

/** A passing `npm run verify`, with these times. */
const makeRun = (times: Partial<CheckRun> = {}): CheckRun => ({
    kind: 'verify',
    at: '2026-12-21T12:00:00.000Z',
    commit: 'abc1234',
    dirty: false,
    ok: true,
    seconds: 60,
    steps: { lint: 10, 'test:game': 50 },
    tests: { 'src/sim/combat.test.ts': 2 },
    game: { 'tests/game/coop.spec.ts': 20 },
    ...times,
});

/** Passing runs whose game test step took these seconds in turn. */
const gameRuns = (...seconds: number[]) =>
    seconds.map((game) => makeRun({ steps: { lint: 10, 'test:game': game } }));

const stepsOf = (run: CheckRun) => run.steps;

describe('readHistory', () => {
    it('reads one run per line and leaves out lines that are not a run', () => {
        const run = makeRun();
        const text = [JSON.stringify(run), '', '{"steps": {', '{"at": "x"}', ''].join('\n');
        expect(readHistory(text)).toEqual([run]);
    });
});

describe('getMedian', () => {
    it('takes the middle value, or the mean of the middle two', () => {
        expect(getMedian([3, 1, 2])).toBe(2);
        expect(getMedian([4, 1, 3, 2])).toBe(2.5);
        expect(getMedian([])).toBeUndefined();
    });
});

describe('getUsualTimes', () => {
    it('takes the median of the latest passing runs only', () => {
        const history = [
            ...gameRuns(100, 100),
            makeRun({ ok: false, steps: { 'test:game': 500 } }),
            ...gameRuns(1, 2, 3),
        ];
        expect(getUsualTimes(history, 'verify', stepsOf, 0, 3)['test:game']).toBe(2);
        expect(getUsualTimes(history, 'verify', stepsOf, 3, 3)['test:game']).toBe(100);
    });

    it('counts for each name only the runs that have it', () => {
        const history = [...gameRuns(1, 1, 1), makeRun({ steps: { build: 7 } })];
        const usual = getUsualTimes(history, 'verify', stepsOf, 0, 2);
        expect(usual).toEqual({ lint: 10, 'test:game': 1, build: 7 });
    });

    it('counts only runs of the same kind', () => {
        const history = [makeRun({ steps: { lint: 20 } }), makeRun({ kind: 'check' })];
        expect(getUsualTimes(history, 'verify', stepsOf)).toEqual({ lint: 20 });
    });
});

describe('findSlowdowns', () => {
    it('warns about a step more than 1.5 times and a second slower than usual', () => {
        const history = gameRuns(40, 50, 60);
        const run = makeRun({ steps: { lint: 10, 'test:game': 82.1 } });
        expect(findSlowdowns(history, run)).toEqual(['slower: test:game 82.1s (usually 50.0s)']);
    });

    it('stays quiet at 1.5 times, and when the difference is under a second', () => {
        const history = [makeRun({ steps: { lint: 1, 'test:game': 50 } })];
        const run = makeRun({ steps: { lint: 1.9, 'test:game': 75 } });
        expect(findSlowdowns(history, run)).toEqual([]);
    });

    it('stays quiet with nothing to compare with', () => {
        const failed = makeRun({ ok: false, steps: { lint: 1 } });
        const check = makeRun({ kind: 'check', steps: { lint: 1 } });
        expect(findSlowdowns([], makeRun())).toEqual([]);
        expect(findSlowdowns([failed, check], makeRun())).toEqual([]);
    });

    it('compares with the latest ten passing runs', () => {
        const history = [
            ...gameRuns(10, 10, 10, 10, 10),
            ...gameRuns(...Array<number>(10).fill(60)),
        ];
        expect(findSlowdowns(history, makeRun({ steps: { 'test:game': 80 } }))).toEqual([]);
    });

    it('warns about unit and game test files by name', () => {
        const run = makeRun({
            tests: { 'src/sim/combat.test.ts': 4 },
            game: { 'tests/game/coop.spec.ts': 31 },
        });
        expect(findSlowdowns([makeRun()], run)).toEqual([
            'slower: combat.test.ts 4.0s (usually 2.0s)',
            'slower: coop.spec.ts 31.0s (usually 20.0s)',
        ]);
    });
});

describe('listSlowest', () => {
    it('lists the three slowest unit and game test files, slowest first', () => {
        const run = makeRun({
            tests: { 'a.test.ts': 0.25, 'b.test.ts': 3, 'c.test.ts': 1, 'd.test.ts': 2 },
            game: { 'tests/game/coop.spec.ts': 12.34 },
        });
        expect(listSlowest(run)).toEqual([
            'slowest tests: b.test.ts 3.0s, d.test.ts 2.0s, c.test.ts 1.0s',
            'slowest game tests: coop.spec.ts 12.3s',
        ]);
    });

    it('leaves out a kind that has no files, such as in `npm run check`', () => {
        expect(listSlowest(makeRun({ tests: {}, game: {} }))).toEqual([]);
    });
});

describe('summarizeTrend', () => {
    it("shows each step's median now and before, with the change, for each kind", () => {
        const history = [
            ...gameRuns(40, 40, 40),
            ...gameRuns(50, 50, 50),
            makeRun({ kind: 'check', seconds: 8, steps: { lint: 8 } }),
        ];
        expect(summarizeTrend(history, 3)).toEqual([
            'npm run check: median seconds of the latest 3 passing runs and the 3 before (1 in all)',
            '          latest   before',
            '  lint       8.0        -',
            '  total      8.0        -',
            'npm run verify: median seconds of the latest 3 passing runs and the 3 before (6 in all)',
            '              latest   before',
            '  lint          10.0     10.0    +0%',
            '  test:game     50.0     40.0   +25%',
            '  total         60.0     60.0    +0%',
        ]);
    });

    it('says so when there are no passing runs', () => {
        expect(summarizeTrend([makeRun({ ok: false })])).toEqual(['no passing runs yet']);
    });
});

describe('getVitestTimes', () => {
    it('takes the seconds of each file, relative to the repo', () => {
        const report = {
            testResults: [{ name: '/repo/src/sim/combat.test.ts', startTime: 1000, endTime: 1250 }],
        };
        expect(getVitestTimes(report, '/repo')).toEqual({ 'src/sim/combat.test.ts': 0.25 });
    });
});

describe('getPlaywrightTimes', () => {
    it('adds up every test and retry of a file, also inside describe blocks', () => {
        const test = (...durations: number[]) => ({
            results: durations.map((duration) => ({ duration })),
        });
        const report = {
            config: { rootDir: '/repo/tests/game' },
            suites: [
                {
                    file: 'coop.spec.ts',
                    specs: [{ tests: [test(1000, 500)] }, { tests: [test(2000)] }],
                    suites: [
                        { file: 'coop.spec.ts', specs: [{ tests: [test(1500)] }], suites: [] },
                    ],
                },
                { file: 'rift.spec.ts', specs: [{ tests: [test(250)] }] },
            ],
        };
        expect(getPlaywrightTimes(report, '/repo')).toEqual({
            'tests/game/coop.spec.ts': 5,
            'tests/game/rift.spec.ts': 0.25,
        });
    });
});

describe('listFlaky', () => {
    it('names what failed on a commit that also passed, and nothing that changes may explain', () => {
        const failed = { ok: false, failed: ['tests/game/coop.spec.ts: walks'] };
        const history = [
            makeRun(failed),
            makeRun(),
            makeRun({ ...failed, dirty: true }),
            makeRun({ ...failed, commit: 'fff0000', failed: ['lint'] }),
        ];
        expect(listFlaky(history)).toEqual(['failed by chance 1x: tests/game/coop.spec.ts: walks']);
    });

    it('knows runs of the same files by their tree, committed or not', () => {
        const failed = { ok: false, dirty: true, failed: ['lint'] };
        const same = [makeRun({ ...failed, tree: 'aaa' }), makeRun({ dirty: true, tree: 'aaa' })];
        expect(listFlaky(same)).toEqual(['failed by chance 1x: lint']);
        const changed = [
            makeRun({ ...failed, tree: 'aaa' }),
            makeRun({ dirty: true, tree: 'bbb' }),
        ];
        expect(listFlaky(changed)).toEqual([]);
    });
});
