import { describe, expect, it } from 'vitest';
import type { Helper, RemoteRun } from './helperChoice.ts';
import {
    describeCaller,
    describeHelper,
    fitWorkers,
    getJobSize,
    hasAll,
    makeListener,
    needsGraphics,
    orderHelpers,
    readAnswer,
    readOffer,
    readRuns,
} from './helperChoice.ts';

const makeHelper = (changes: Partial<Helper> = {}): Helper => ({
    name: 'one',
    system: 'mac',
    root: '/home/helper',
    cores: 8,
    gameTestWorkers: 3,
    hasGraphics: true,
    isOpen: true,
    isTurnTaken: false,
    jobs: [],
    ...changes,
});

const makeRun = (helper: string, command: string, seconds: number, code = 0): RemoteRun => ({
    ...{ at: '2026-12-29T12:00:00.000Z', helper, command, seconds, code },
});

const toWords = (command: string) => command.split(' ');

describe('readAnswer', () => {
    const answer = [
        'system linux',
        'root /home/helper',
        'cores 16',
        'gameTestWorkers 6',
        'graphics no',
        'state closing',
        'turn taken',
        'job running 65 Baker  dev*\tnpm run check',
        '',
    ];

    it('reads what a computer has and does', () => {
        expect(readAnswer('one', answer.join('\n'))).toEqual(
            makeHelper({
                ...{ system: 'linux', cores: 16, gameTestWorkers: 6, hasGraphics: false },
                ...{ isOpen: false, isTurnTaken: true },
                jobs: [
                    {
                        state: 'running',
                        seconds: 65,
                        caller: 'Baker  dev*',
                        title: 'npm run check',
                    },
                ],
            }),
        );
    });

    it('takes nothing that stops halfway or is something else', () => {
        expect(readAnswer('one', answer.slice(0, 4).join('\n'))).toBeUndefined();
        expect(readAnswer('one', 'Welcome!')).toBeUndefined();
    });
});

describe('getJobSize', () => {
    it.each([
        'npm run check',
        'npm run verify',
        'npm run test:game',
        'npm run perf',
        'npx playwright test',
        'npx playwright test --workers 6',
        'npx playwright test --workers=6 --retries 1',
    ])('gives a whole computer to %s', (command) => {
        expect(getJobSize(toWords(command))).toBe('big');
    });

    it.each([
        'npx playwright test briar --workers 6',
        'npx playwright test --workers=6 tests/game/briar.spec.ts',
        'npx playwright test -g heals',
        'npx vitest run scripts/checkHistory.test.ts',
        'npm run check:times',
    ])('lets others run beside %s', (command) => {
        expect(getJobSize(toWords(command))).toBe('small');
    });
});

describe('what a job needs', () => {
    it('knows what opens the game', () => {
        expect(needsGraphics(toWords('npx playwright test briar'))).toBe(true);
        expect(needsGraphics(toWords('npm run models:flicker -- chair'))).toBe(true);
        expect(needsGraphics(toWords('npm run check'))).toBe(false);
    });

    it('asks for a system, graphics or one computer by its name', () => {
        const helper = makeHelper({ hasGraphics: false });
        expect(hasAll(helper, [])).toBe(true);
        expect(hasAll(helper, ['mac', 'one'])).toBe(true);
        expect(hasAll(helper, ['linux'])).toBe(false);
        expect(hasAll(helper, ['mac', 'graphics'])).toBe(false);
    });
});

describe('fitWorkers', () => {
    const helper = makeHelper({ cores: 4, gameTestWorkers: 1 });
    const fit = (command: string) => fitWorkers(toWords(command), helper).join(' ');

    it('asks for no more than the computer lends', () => {
        expect(fit('npx playwright test --workers 6')).toBe('npx playwright test --workers 1');
        expect(fit('npx playwright test -j=6')).toBe('npx playwright test -j=1');
        expect(fit('npx vitest run --maxWorkers=9')).toBe('npx vitest run --maxWorkers=4');
        expect(fit('npx vitest run --maxWorkers=50%')).toBe('npx vitest run --maxWorkers=2');
    });

    it('leaves the rest of a command alone', () => {
        expect(fit('npx vitest run --maxWorkers=2 6')).toBe('npx vitest run --maxWorkers=2 6');
    });
});

describe('orderHelpers', () => {
    const slow = makeHelper({ name: 'slow', cores: 16 });
    const fast = makeHelper({ name: 'fast', cores: 8 });
    const order = (helpers: Helper[], runs: RemoteRun[]) =>
        orderHelpers(helpers, runs, 'check').map(({ name }) => name);

    it('goes by how long the same command took', () => {
        const runs = [
            ...[makeRun('slow', 'check', 60), makeRun('fast', 'check', 40)],
            ...[makeRun('slow', 'other', 1), makeRun('fast', 'other', 90)],
        ];
        expect(order([slow, fast], runs)).toEqual(['fast', 'slow']);
    });

    it('goes by other commands that both have run, if one never ran this one', () => {
        const runs = [
            ...[makeRun('slow', 'check', 1), makeRun('slow', 'other', 60)],
            makeRun('fast', 'other', 40),
        ];
        expect(order([slow, fast], runs)).toEqual(['fast', 'slow']);
    });

    it('goes by the cores that they lend, if nothing is known', () => {
        expect(order([fast, slow], [])).toEqual(['slow', 'fast']);
    });

    it('forgets old times, and leaves out runs that failed', () => {
        const runs = [
            ...[
                makeRun('slow', 'check', 1),
                ...[1, 2, 3, 4, 5].map(() => makeRun('slow', 'check', 60)),
            ],
            ...[makeRun('slow', 'check', 1, 1), makeRun('fast', 'check', 40)],
        ];
        expect(order([slow, fast], runs)).toEqual(['fast', 'slow']);
    });

    it('takes a computer without a big job first', () => {
        const runs = [makeRun('slow', 'check', 60), makeRun('fast', 'check', 40)];
        expect(order([slow, { ...fast, isTurnTaken: true }], runs)).toEqual(['slow', 'fast']);
    });
});

describe('readRuns', () => {
    it('leaves out a line that is cut off', () => {
        const run = makeRun('one', 'check', 5);
        expect(readRuns(`${JSON.stringify(run)}\n{"at": "2026\n\n`)).toEqual([run]);
    });
});

describe('makeListener', () => {
    const listen = (chunks: string[]) => {
        const heard: string[] = [];
        const take = makeListener('ab', (message) => heard.push(message));
        return { shown: chunks.map(take).join(''), heard };
    };

    it('takes messages out of the output, wherever it is cut', () => {
        const text = 'one\r\n\x1eab ready\r\ntwo \x1eab ended 0 5\r\nthree';
        const whole = { shown: 'one\r\ntwo three', heard: ['ready', 'ended 0 5'] };
        expect(listen([text])).toEqual(whole);
        expect(listen([...text])).toEqual(whole);
    });

    it('shows what only looks like a message', () => {
        const text = 'a \x1ecd ready\r\n\x1e\x1e b';
        expect(listen([text])).toEqual({ shown: text, heard: [] });
    });
});

describe('describing', () => {
    it('says who is there, and what they are doing', () => {
        const job = {
            state: 'running',
            seconds: 65,
            caller: 'Baker  dev*',
            title: 'npm run check',
        };
        expect(describeHelper('one', undefined)).toEqual(['one: not there']);
        expect(describeHelper('one', makeHelper())).toEqual([
            'one: open, mac, 8 cores, nothing running',
        ]);
        const busy = makeHelper({ isOpen: false, isTurnTaken: true, jobs: [job] });
        expect(describeHelper('one', busy)).toEqual([
            'one: wrapping up, takes no new jobs, mac, 8 cores',
            '  running  Baker  dev*  npm run check  (1 min 5 s)',
        ]);
    });

    it('names whoever calls, with their branch and whether it has changes', () => {
        expect(describeCaller('Baker\n', 'dev', true)).toBe('Baker  dev*');
        expect(describeCaller('', 'dev', false)).toBe('dev');
        expect(describeCaller('B\x1b[31m\tker\nsecond', '', false)).toBe('B31mker  -');
    });
});

describe('readOffer', () => {
    it('takes only the name of a computer in the home network, and a port', () => {
        expect(readOffer('/garage-Mac.local/22522')).toEqual({
            ...{ address: 'garage-Mac.local', port: 22522 },
        });
        for (const path of ['/', '/garage.local', '/garage.local/22', '/example.com/22522'])
            expect(readOffer(path)).toBeUndefined();
        expect(readOffer('/a.local%0AProxyCommand/22522')).toBeUndefined();
    });
});
