import type { ChildProcess } from 'node:child_process';
import { execFileSync, spawn } from 'node:child_process';
import {
    chmodSync,
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeListener, readAnswer } from './helperChoice.ts';

// A helper in a folder of its own, without SSH. Stand-ins take the place of what boxes a command in, as these tests
// may run in such a box themselves, and of Node, which it would install.
let root: string;
let children: ChildProcess[];
/** In MB. */
let freeMemory: number;

const writeProgram = (path: string, text: string) => {
    writeFileSync(path, `#!/bin/bash\n${text}\n`);
    chmodSync(path, 0o755);
};

beforeEach(() => {
    children = [];
    freeMemory = 32_000;
    root = mkdtempSync(join(tmpdir(), 'helper-'));
    for (const folder of [
        'boxes',
        'settings',
        'programs',
        'node/bin',
        'checkouts/test/node_modules',
    ])
        mkdirSync(join(root, folder), { recursive: true });
    copyFileSync(join(import.meta.dirname, 'remoteBox.sh'), join(root, 'boxes/test.sh'));
    writeFileSync(join(root, 'settings/state'), 'open\n');
    for (const file of ['package-lock.json', 'node_modules/.installedLock'])
        writeFileSync(join(root, 'checkouts/test', file), '{}\n');
    writeProgram(join(root, 'node/bin/node'), '');
    writeProgram(join(root, 'programs/sandbox-exec'), 'shift 4; exec "$@"');
    writeProgram(
        join(root, 'programs/bwrap'),
        'while [ "$1" != --chdir ]; do shift; done; shift 2; exec "$@"',
    );
});

afterEach(() => {
    for (const child of children) child.kill('SIGKILL');
    rmSync(root, { recursive: true, force: true });
});

const getEnv = () => ({
    ...process.env,
    PATH: `${join(root, 'programs')}:${process.env.PATH}`,
    ENTAILORMENT_LEND: join(root, 'settings'),
    ENTAILORMENT_CORES: '8',
    ENTAILORMENT_FREE_MEMORY: `${freeMemory}`,
    ENTAILORMENT_GRAPHICS: 'no',
});
const ask = () => {
    const words = [join(root, 'boxes/test.sh'), 'ask'];
    return readAnswer('test', execFileSync('bash', words, { env: getEnv(), encoding: 'utf8' }));
};

/** Starts a job, and hears what it says. */
const startJob = (id: string, size: 'big' | 'small', wait: number, script: string) => {
    const words = [size, `${wait}`, 'none', `Baker  ${id}`, `job ${id}`, 'bash', '-c', script];
    const child = spawn('bash', [join(root, 'boxes/test.sh'), 'job', id, ...words], {
        env: getEnv(),
        stdio: ['pipe', 'pipe', 'inherit'],
    });
    children.push(child);
    const messages: string[] = [];
    let output = '';
    let notify = () => {};
    const listen = makeListener(id, (message) => {
        messages.push(message);
        notify();
    });
    child.stdout.on('data', (chunk: Buffer) => {
        output += listen(chunk.toString());
        notify();
    });
    const closed = new Promise<void>((done) => child.on('close', () => done()));
    const waitFor = (isThere: () => boolean) =>
        new Promise<void>((done) => {
            notify = () => {
                if (isThere()) done();
            };
            notify();
        });
    return {
        child,
        messages,
        closed,
        getOutput: () => output,
        hear: (word: string) => waitFor(() => messages.some((one) => one.startsWith(word))),
        see: (text: string) => waitFor(() => output.includes(text)),
        answer: (word: string) => child.stdin.write(`${word}\n`),
    };
};
const readEnded = () => readFileSync(join(root, 'jobs/ended'), 'utf8').trim().split('\n');
const listNotes = () => readdirSync(join(root, 'jobs')).filter((file) => file !== 'ended');

describe('remoteBox.sh', () => {
    it('says what the computer lends, and that it is free', () => {
        expect(ask()).toMatchObject({
            ...{ cores: 8, gameTestWorkers: 3, hasGraphics: false },
            ...{ isOpen: true, isTurnTaken: false, jobs: [] },
        });
    });

    it('runs a command with what is lent, and writes down how it ended', async () => {
        const job = startJob(
            'a',
            'big',
            0,
            'echo "$ENTAILORMENT_CORES $GAME_TEST_WORKERS"; exit 3',
        );
        await job.hear('ready');
        job.answer('go');
        await job.hear('ended 3');
        job.answer('done');
        await job.closed;
        expect(job.getOutput()).toContain('8 3');
        expect(readEnded()).toEqual([expect.stringMatching(/^\d+\t\d+\t3\tBaker {2}a\tjob a$/)]);
        expect(listNotes()).toEqual([]);
    });

    it('gives the turn to one big job at a time, with small ones beside it', async () => {
        const first = startJob('a', 'big', 0, 'true');
        await first.hear('ready');
        const second = startJob('b', 'big', 60, 'true');
        const impatient = startJob('c', 'big', 0, 'true');
        const small = startJob('d', 'small', 0, 'true');
        await Promise.all([impatient.hear('busy'), small.hear('ready')]);
        expect(second.messages).toEqual([]);
        expect(ask()).toMatchObject({ isTurnTaken: true });
        first.answer('go');
        await second.hear('ready');
        expect(first.messages[1]).toMatch(/^ended 0/);
    });

    it('takes no new jobs while it closes, and sends away who waits', async () => {
        const first = startJob('a', 'big', 0, 'true');
        await first.hear('ready');
        const second = startJob('b', 'big', 60, 'true');
        writeFileSync(join(root, 'settings/state'), 'closing\n');
        const third = startJob('c', 'small', 0, 'true');
        await Promise.all([second.hear('closing'), third.hear('closing')]);
        first.answer('go');
        await first.hear('ended 0');
    });

    it('uses fewer cores when memory is short, and none when there is too little', async () => {
        freeMemory = 5500;
        const job = startJob('a', 'big', 0, 'echo "$ENTAILORMENT_CORES $GAME_TEST_WORKERS"');
        await job.hear('ready');
        job.answer('go');
        await job.hear('ended 0');
        expect(job.getOutput()).toContain('4 1');
        expect(ask()?.jobs).toMatchObject([{ title: 'job a (on 4 cores, as memory is short)' }]);
        job.answer('done');
        await job.closed;
        freeMemory = 3000;
        expect(ask()).toMatchObject({ isTurnTaken: true });
        const late = startJob('b', 'big', 0, 'true');
        await late.hear('busy');
    });

    it('ends the command when the caller is gone', async () => {
        const job = startJob('a', 'big', 0, 'echo started; sleep 2; touch late; sleep 60');
        await job.hear('ready');
        job.answer('go');
        await job.see('started');
        job.child.kill('SIGHUP');
        await job.closed;
        expect(readEnded()).toEqual([expect.stringMatching(/\tstopped\tBaker {2}a\tjob a$/)]);
        expect(ask()).toMatchObject({ isTurnTaken: false, jobs: [] });
        expect(existsSync(join(root, 'checkouts/test/late'))).toBe(false);
    });

    it('says that it was taken back, rather than that the job failed', async () => {
        const job = startJob('a', 'big', 0, 'echo started; sleep 60');
        await job.hear('ready');
        job.answer('go');
        await job.see('started');
        writeFileSync(join(root, 'settings/state'), 'closed\n');
        job.child.kill('SIGTERM');
        await job.closed;
        expect(job.messages).toEqual(['ready', 'takenBack']);
    });
});
