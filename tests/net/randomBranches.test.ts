import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { JsonRecord, Migration } from '../../src/server/migrations/allMigrations.ts';
import { createSaveFile } from '../../src/server/saveFile.ts';
import type { SaveData } from '../../src/server/saveFormat.ts';
import { createDice, getSeeds } from '../support/randomRuns.ts';

const note = (name: string): Migration => ({
    name,
    migrate: (save) => ({ ...save, world: { ...(save.world as JsonRecord), [name]: 1 } }),
});
/** What each branch's version of the game knows. Two have a format 2 of their own. */
const branches: Readonly<Record<string, readonly Migration[]>> = {
    main: [],
    stash: [note('to2Stash')],
    season: [note('to2Season')],
    pets: [note('to2Stash'), note('to3Pets')],
};
const VISITS = 14;
const COPY_FOLDERS = ['named', 'beforeUpgrade', 'older', 'daily'];

let folder: string;
beforeEach(() => (folder = mkdtempSync(join(tmpdir(), 'random-branches-'))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const createData = (mark: string): SaveData => ({ world: { mark }, players: [], leftOver: [] });

it.each(getSeeds(12))('switching between branches loses no save, seed %i', (seed) => {
    const { roll, isOneIn, pick } = createDice(seed);
    const path = join(folder, 'play.json');
    const read = () => (existsSync(path) ? readFileSync(path, 'utf8') : undefined);
    const readCopies = () =>
        COPY_FOLDERS.map((name) => join(folder, 'play', name))
            .filter((copies) => existsSync(copies))
            .flatMap((copies) => readdirSync(copies).map((name) => join(copies, name)))
            .map((copy) => readFileSync(copy, 'utf8'));
    let time = Date.UTC(2026, 0, 1);
    let marks = 0;
    const trail: string[] = [];

    for (let visit = 0; visit < VISITS; visit++) {
        const branch = pick(Object.keys(branches)) ?? 'main';
        const migrations = branches[branch] ?? [];
        trail.push(branch);
        const story = () => trail.join(', ');
        const before = read();
        const file = createSaveFile(path, { migrations, log() {}, now: () => new Date(time) });
        if (file.isBlocked) {
            file.write(createData('unsaved'));
            expect(read(), story()).toBe(before);
            const [, name] = /: load "?([^"]+?)"?$/.exec(file.problem ?? '') ?? [];
            if (name === undefined || isOneIn(4)) continue;
            trail.push('load');
            const data = file.open(name);
            expect(data.world.mark, story()).not.toBe('unsaved');
            file.keepBefore('load', createData('unsaved'));
            file.release();
            file.write(data);
            expect(readCopies(), story()).toContain(before);
            expect(file.problem, story()).toBeUndefined();
        } else if (before !== undefined) {
            const { world } = JSON.parse(before) as { world: JsonRecord };
            expect(file.found?.world.mark, story()).toBe(world.mark);
        }
        for (let left = 1 + roll(4); left > 0; left--) {
            time += roll(3) * 11 * 60 * 1000;
            file.write(createData(`${branch} ${++marks}`));
        }
        if (before === undefined) continue;
        const { migrations: done } = JSON.parse(before) as { migrations: string[] };
        if (done.length < migrations.length) expect(readCopies(), story()).toContain(before);
    }
});
