import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createPlayBuilds, readPage, readPages } from './playBuilds.ts';

// With a small repository of its own, whose "build" copies a file.

let root: string;
let repo: string;
let place: string;
let builds: ReturnType<typeof createPlayBuilds>;

const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
function commit(subject: string, files: Record<string, string>) {
    for (const [path, text] of Object.entries(files)) {
        mkdirSync(dirname(join(repo, path)), { recursive: true });
        writeFileSync(join(repo, path), text);
    }
    git('add', '.');
    git('-c', 'user.name=Test', '-c', 'user.email=test@localhost', 'commit', '-qm', subject);
}

beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'play-'));
    repo = join(root, 'repo');
    place = join(root, 'place');
    for (const folder of ['node_modules', 'logs'])
        mkdirSync(join(repo, folder), { recursive: true });
    git('init', '-q', '-b', 'main');
    // Without a slash, because they are symlinks in the worktree.
    commit('First', {
        '.gitignore': 'node_modules\nlogs\ndist\n',
        'src/server/main.ts': '',
        'page.html': '<head></head>first',
    });
    git('checkout', '-q', '-b', 'newer');
    commit('Second', {
        'src/server/main.ts': "read('--port'); read('--terminal');",
        'page.html': '<head></head>second',
    });
    git('checkout', '-q', '-b', 'broken');
    commit('Third', { 'page.html': 'broken' });
    builds = createPlayBuilds({
        repo,
        place,
        async build(cwd, dist) {
            const page = readFileSync(join(cwd, 'page.html'), 'utf8');
            await Promise.resolve();
            if (page === 'broken') throw new Error('A colon is missing');
            mkdirSync(join(cwd, dist), { recursive: true });
            writeFileSync(join(cwd, dist, 'index.html'), page);
        },
    });
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('knows the branches, and what the server of each understands', async () => {
    const listed = await builds.list();
    expect(listed.map(({ name }) => name).sort()).toEqual(['broken', 'main', 'newer']);
    for (const { committedAt = 0 } of listed) expect(committedAt).toBeGreaterThan(1e12);
    expect(await builds.find('main')).toMatchObject({
        knowsPort: false,
        knowsTerminal: false,
        knowsSave: false,
    });
    const newer = await builds.find('newer');
    expect(newer).toMatchObject({ knowsPort: true, knowsTerminal: true });
    expect(newer.title).toMatch(/^[0-9a-f]+ Second \(\d+ \w+ \d+:\d+, .+ ago\)$/);
    expect((await builds.find(newer.commit.slice(0, 8))).commit).toBe(newer.commit);
});

it('takes names only as names of commits', async () => {
    const mark = join(root, 'mark');
    for (const name of [
        'nothing',
        '',
        `main; touch ${mark}`,
        `$(touch ${mark})`,
        `--output=${mark}`,
        '--all',
        'main:page.html',
        'main newer',
    ])
        await expect(builds.find(name), name).rejects.toThrow('There is no branch or commit');
    expect(existsSync(mark)).toBe(false);
});

it('builds each commit in a folder of its own, and stays with the last if one fails', async () => {
    const first = await builds.prepare(await builds.find('main'));
    const second = await builds.prepare(await builds.find('newer'), first);
    expect(readPage(first, "say('$&')")).toBe("<head><script>say('$&')</script></head>first");
    expect(readPage(second, '')).toContain('second');
    expect(existsSync(join(place, 'node_modules'))).toBe(true);

    await expect(builds.prepare(await builds.find('broken'), second)).rejects.toThrow(
        /Third \(.+\) doesn't build:\nA colon is missing/,
    );
    const isCheckedOut = (text: string) =>
        expect(readFileSync(join(place, 'page.html'), 'utf8')).toContain(text);
    isCheckedOut('second');
    expect(readPage(second, '')).toContain('second');

    await builds.goBack(first, second);
    isCheckedOut('first');
    expect(existsSync(second.dist)).toBe(false);
    // The branches themselves are left where they were.
    expect(git('branch', '--show-current').trim()).toBe('broken');
});

it('has the tools at addresses of their own, in builds that know them', () => {
    const dist = mkdtempSync(join(root, 'dist-'));
    writeFileSync(join(dist, 'index.html'), '<head></head>game');
    expect([...readPages({ dist }, '').keys()]).toEqual(['/']);
    writeFileSync(join(dist, 'workshop.html'), '<head></head>workshop');
    expect(readPages({ dist }, 'go()').get('/workshop')).toBe(
        '<head><script>go()</script></head>workshop',
    );
    writeFileSync(join(dist, 'sounds.html'), '<head></head>sounds');
    writeFileSync(join(dist, 'numbers.html'), '<head></head>numbers');
    writeFileSync(join(dist, 'rifts.html'), '<head></head>rifts');
    writeFileSync(join(dist, 'riftGame.html'), '<head></head>the game in it');
    expect([...readPages({ dist }, '').keys()]).toEqual(
        ['', 'workshop', 'sounds', 'numbers', 'rifts', 'riftGame'].map((name) => `/${name}`),
    );
});
