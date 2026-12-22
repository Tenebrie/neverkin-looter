import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { JsonRecord, Migration } from './migrations/allMigrations.ts';
import { getFormat, migrations } from './migrations/allMigrations.ts';
import { createSaveFile } from './saveFile.ts';
import type { SaveData } from './saveFormat.ts';

let folder: string;
let path: string;
let logged: string[];
let time: number;
beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'saveFile-'));
    path = join(folder, 'play.json');
    logged = [];
    time = Date.now();
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const open = (its: readonly Migration[] = []) =>
    createSaveFile(path, {
        migrations: its,
        now: () => new Date(time),
        log: (line) => logged.push(line),
    });
const createData = (mark: string): SaveData => ({ world: { mark }, players: [], leftOver: [] });
const write = (format: number, world: JsonRecord) =>
    writeFileSync(path, JSON.stringify({ format, world, players: [] }));
const list = (name: string) =>
    existsSync(join(folder, 'play', name)) ? readdirSync(join(folder, 'play', name)).sort() : [];

/** Each notes its number in the world, and the third drops something. */
const note = (from: number): Migration => ({
    from,
    migrate: (save) => {
        const world = save.world as JsonRecord;
        return { ...save, world: { ...world, steps: [...(world.steps as []), from] } };
    },
});
const chain = [note(1), note(2), note(3)];

describe('migrations', () => {
    it('are listed in order, without gaps or duplicates', () => {
        expect(
            migrations.map(({ from }) => from),
            'Each migration starts from the format that the one before it leads to, from 1 on',
        ).toEqual(migrations.map((_, index) => index + 1));
        expect(getFormat(migrations)).toBe(migrations.length + 1);
        expect(getFormat(chain)).toBe(4);
    });

    it.each([
        [1, [1, 2, 3]],
        [2, [2, 3]],
        [3, [3]],
        [4, []],
    ])('bring a save in format %i up to date', (format, steps) => {
        write(format, { steps: [] });
        const file = open(chain);
        expect(file.found?.world).toEqual({ steps });
        // Nothing is written until there is something to save.
        expect((JSON.parse(readFileSync(path, 'utf8')) as { format: number }).format).toBe(format);
        file.write(file.found ?? createData(''));
        const now = JSON.parse(readFileSync(path, 'utf8')) as object;
        expect(now).toEqual({ format: 4, world: { steps }, players: [], leftOver: [] });
        expect(list('beforeUpgrade')).toHaveLength(format < 4 ? 1 : 0);
    });

    it('that fail leave the file as it is, and say so', () => {
        const failing = {
            from: 2,
            migrate: () => {
                throw new Error('No stash');
            },
        };
        write(1, { steps: [] });
        const before = readFileSync(path, 'utf8');
        const file = open([note(1), failing, note(3)]);
        expect(file.found).toBeUndefined();
        expect(file.problem).toContain('from format 2 to 3 failed: No stash');
        expect(logged.join()).toContain('No stash');
        file.write(createData('new'));
        expect(readFileSync(path, 'utf8')).toBe(before);
        expect(readdirSync(folder)).toEqual(['play.json']);
    });

    it('can keep what they have no place for', () => {
        const dropping: Migration = {
            from: 1,
            migrate: ({ world, ...save }) => ({ ...save, world: {}, leftOver: [world ?? null] }),
        };
        write(1, { stash: 3 });
        expect(open([dropping]).found).toMatchObject({ world: {}, leftOver: [{ stash: 3 }] });
    });

    it('that lost something can be repaired, as the copy from before stays and can be loaded', () => {
        write(1, { stash: 3 });
        const lossy: Migration = { from: 1, migrate: (save) => ({ ...save, world: {} }) };
        const file = open([lossy]);
        for (let count = 0; count < 12; count++) {
            file.write(createData(`${count}`));
            time += 11 * 60 * 1000;
        }
        // The ordinary ones are cleared.
        expect(list('older')).toHaveLength(5);
        const [name = ''] = list('beforeUpgrade').map((one) => one.replace('.json', ''));
        expect(name).toMatch(/^before-upgrade-from-1-\d{4}-/);

        const repaired: Migration = { from: 1, migrate: (save) => save };
        const later = open([repaired]);
        expect(later.getNames()).toContain(name);
        expect(later.open(name).world).toEqual({ stash: 3 });
    });
});

describe('the file', () => {
    it('is only written if something changed, and never left half done', () => {
        const file = open();
        file.write(createData('a'));
        rmSync(path);
        file.write(createData('a'));
        expect(existsSync(path)).toBe(false);
        file.write(createData('b'));
        expect(open().found?.world).toEqual({ mark: 'b' });
        expect(readdirSync(folder).filter((name) => name.endsWith('.tmp'))).toEqual([]);
    });

    it('is not written over what another game saved', () => {
        const [one, two] = [open(), open()];
        one.write(createData('one'));
        two.write(createData('two'));
        expect(two.problem).toContain('Something else has changed play.json');
        one.write(createData('more'));
        expect(one.problem).toBeUndefined();
        expect(open().found?.world).toEqual({ mark: 'more' });
    });

    it('that is broken is put aside, and the newest copy that can be read takes its place', () => {
        const file = open();
        file.write(createData('a'));
        file.write(createData('b'));
        writeFileSync(path, '');
        const next = open();
        expect(next.found?.world).toEqual({ mark: 'a' });
        expect(logged.join('\n')).toMatch(
            /play\.json can't be read.*\nGoing on from the copy older-/,
        );
        expect(list('broken')).toHaveLength(1);
        next.write(createData('c'));
        expect(open().found?.world).toEqual({ mark: 'c' });
        for (const text of ['[]', '{}', '{"format":1}', '{"format":0,"world":{},"players":[]}']) {
            writeFileSync(path, text);
            open();
            expect(existsSync(path), text).toBe(false);
        }
    });

    it('that cannot be written says so until it can', () => {
        const file = open();
        // A folder in place of the file.
        mkdirSync(path);
        file.write(createData('a'));
        expect(file.problem).toContain("can't be saved");
        expect(file.isBlocked).toBe(false);
        rmSync(path, { recursive: true });
        file.write(createData('a'));
        expect(file.problem).toBeUndefined();
        expect(open().found?.world).toEqual({ mark: 'a' });
    });

    it('keeps names apart from the copies it makes itself', () => {
        const file = open();
        file.write(createData('a'));
        file.write(createData('b'));
        const [older = ''] = file.getNames();
        expect(() => file.keep(older, createData('c'))).toThrow('a copy that the game made');
        file.keep('mine', createData('c'));
        expect(file.getNames()).toEqual(['mine', older]);
        expect(() => file.open('../play')).toThrow('Nothing is saved as');
    });
});
