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
    // Noon tomorrow: some of these tell one day from the next, and no file is newer than that.
    time = new Date().setHours(36, 0, 0, 0);
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const open = (its: readonly Migration[] = []) =>
    createSaveFile(path, {
        migrations: its,
        now: () => new Date(time),
        log: (line) => logged.push(line),
    });
const createData = (mark: string): SaveData => ({ world: { mark }, players: [], leftOver: [] });
const write = (done: readonly string[], world: JsonRecord) =>
    writeFileSync(path, JSON.stringify({ migrations: done, world, players: [] }));
const readNames = () =>
    (JSON.parse(readFileSync(path, 'utf8')) as { migrations: string[] }).migrations;
const list = (name: string) =>
    existsSync(join(folder, 'play', name)) ? readdirSync(join(folder, 'play', name)).sort() : [];

/** Each notes its name in the world. */
const note = (name: string): Migration => ({
    name,
    migrate: (save) => {
        const world = save.world as JsonRecord;
        return { ...save, world: { ...world, steps: [...(world.steps as []), name] } };
    },
});
const names = ['to2Stash', 'to3Pets', 'to4Seasons'];
const chain = names.map(note);

describe('migrations', () => {
    it('are listed in order, without gaps or duplicates, each in a file named after it', () => {
        const help =
            'Each migration is named after the format it leads to, from 2 on, and what it is for, such as to2StashPerCharacter, and so is its file';
        const listed = migrations.map(({ name }) => name);
        const formats = listed.map((name) => Number(/^to(\d+)[A-Z]\w+$/.exec(name)?.[1]));
        expect(formats, help).toEqual(migrations.map((_, index) => index + 2));
        const files = readdirSync(join(import.meta.dirname, 'migrations'))
            .map((file) => file.replace('.ts', ''))
            .filter((file) => file !== 'allMigrations');
        expect(files.sort(), help).toEqual(listed.toSorted());
        expect(getFormat(chain)).toBe(4);
    });

    it.each([0, 1, 2, 3])('bring a save that went through %i of 3 up to date', (count) => {
        write(names.slice(0, count), { steps: [] });
        const file = open(chain);
        const steps = names.slice(count);
        expect(file.found?.world).toEqual({ steps });
        // Nothing is written until there is something to save.
        expect(readNames()).toEqual(names.slice(0, count));
        file.write(file.found ?? createData(''));
        expect(readNames()).toEqual(names);
        expect(open(chain).found?.world).toEqual({ steps });
        const [copy] = list('beforeUpgrade');
        if (count === 3) expect(copy).toBeUndefined();
        else expect(copy).toMatch(new RegExp(`^before-upgrade-from-${count + 1}-`));
    });

    it.each([
        ['more', names, ['to2Stash']],
        ['others, as on another branch', ['to2Stash'], ['to2Season']],
        ['the same in another order', ['to3Pets', 'to2Stash'], names],
    ])('that went through %s are left alone', (_, done, known) => {
        write(done, { stash: 'full' });
        const before = readFileSync(path, 'utf8');
        const file = open(known.map(note));
        expect(file.found).toBeUndefined();
        expect(file.problem).toContain('another version of the game');
        file.write(createData('new'));
        expect(readFileSync(path, 'utf8')).toBe(before);
    });

    it('that another version made can be left behind for a copy, and are kept', () => {
        write([], { mark: 'old', steps: [] });
        const newer = open(chain);
        newer.write({ ...createData('new') });
        time += 11 * 60 * 1000;
        newer.write({ ...createData('newer') });
        const there = readFileSync(path, 'utf8');

        const older = open();
        const [, name = ''] = /: load (\S+)$/.exec(older.problem ?? '') ?? [];
        expect(name).toMatch(/^before-upgrade-from-1-/);
        expect(() => older.keep('mine', createData('x'))).toThrow('another version');
        expect(older.open(name).world).toEqual({ mark: 'old', steps: [] });
        const aside = older.release() ?? '';
        expect(aside).toMatch(/^from-another-version-/);
        expect(older.problem).toBeUndefined();
        older.write(older.open(name));
        expect(open().found?.world).toMatchObject({ mark: 'old' });
        expect(() => older.open(aside)).toThrow('another version');
        expect(readFileSync(join(folder, 'play/named', `${aside}.json`), 'utf8')).toBe(there);
        expect(open(chain).open(aside).world).toEqual({ mark: 'newer' });
        // What only the newer one can read is not cleared away here.
        const [unreadable = ''] = list('older');
        for (let count = 0; count < 20; count++) {
            time += 11 * 60 * 1000;
            older.write(createData(`${count}`));
        }
        expect(list('older')).toContain(unreadable);
        expect(list('older')).toHaveLength(6);
    });

    it('that fail leave the file as it is, and say so', () => {
        const failing: Migration = {
            name: 'to3Pets',
            migrate: () => {
                throw new Error('No stash');
            },
        };
        write([], { steps: [] });
        const before = readFileSync(path, 'utf8');
        const file = open([note('to2Stash'), failing, note('to4Seasons')]);
        expect(file.found).toBeUndefined();
        expect(file.problem).toContain('to3Pets failed: No stash');
        expect(logged.join()).toContain('No stash');
        file.write(createData('new'));
        expect(readFileSync(path, 'utf8')).toBe(before);
        expect(readdirSync(folder)).toEqual(['play.json']);
    });

    it('can keep what they have no place for', () => {
        const dropping: Migration = {
            name: 'to2Stash',
            migrate: ({ world, ...save }) => ({ ...save, world: {}, leftOver: [world ?? null] }),
        };
        write([], { stash: 3 });
        expect(open([dropping]).found).toMatchObject({ world: {}, leftOver: [{ stash: 3 }] });
    });

    it('that lost something can be repaired, as the copy from before stays and can be loaded', () => {
        write([], { stash: 3 });
        const lossy: Migration = { name: 'to2Stash', migrate: (save) => ({ ...save, world: {} }) };
        const file = open([lossy]);
        for (let count = 0; count < 12; count++) {
            file.write(createData(`${count}`));
            time += 11 * 60 * 1000;
        }
        // The ordinary ones are cleared.
        expect(list('older')).toHaveLength(5);
        const [name = ''] = list('beforeUpgrade').map((one) => one.replace('.json', ''));
        expect(name).toMatch(/^before-upgrade-from-1-\d{4}-/);

        const repaired: Migration = { name: 'to2Stash', migrate: (save) => save };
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
        rmSync(join(folder, 'play'), { recursive: true });
        for (const text of [
            '[]',
            '{}',
            '{"migrations":[]}',
            '{"migrations":2,"world":{},"players":[]}',
        ]) {
            writeFileSync(path, text);
            open();
            expect(existsSync(path), text).toBe(false);
        }
    });

    it('that is broken is left alone if no older copy can be read, and so are the copies', () => {
        write(names, { mark: 'newer' });
        const newer = open(chain);
        newer.write(createData('newest'));
        const copies = [...list('older'), ...list('daily')];
        writeFileSync(path, '');
        const file = open();
        expect(file.found).toBeUndefined();
        expect(file.problem).toContain('neither can its older copies');
        expect(file.problem).toContain('There is no copy that this version can use');
        for (let count = 0; count < 8; count++) {
            time += 11 * 60 * 1000;
            file.write(createData(`${count}`));
        }
        expect(readFileSync(path, 'utf8')).toBe('');
        expect([...list('older'), ...list('daily')]).toEqual(copies);
        expect(list('broken')).toEqual([]);
        // The version that can read them goes on from there.
        expect(open(chain).found?.world).toEqual({ mark: 'newer' });
    });

    it('has a copy of how each day began, for the last 14', () => {
        const file = open();
        file.write(createData('day 0'));
        for (let day = 1; day <= 20; day++) {
            time += 24 * 60 * 60 * 1000;
            file.write(createData(`noon ${day}`));
            time += 60 * 1000;
            file.write(createData(`day ${day}`));
        }
        const daily = file.getNames().filter((name) => name.startsWith('daily-'));
        expect(daily).toHaveLength(14);
        const marks = daily.map((name) => file.open(name).world.mark).sort();
        expect(marks).toEqual(Array.from({ length: 14 }, (_, index) => `day ${index + 6}`).sort());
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
        const own = file.getNames();
        expect(own.map((name) => name.split('-')[0])).toEqual(['older', 'daily']);
        for (const name of own)
            expect(() => file.keep(name, createData('c'))).toThrow('a copy that the game made');
        file.keep('mine', createData('c'));
        expect(file.getNames()).toEqual(['mine', ...own]);
        expect(() => file.open('../play')).toThrow('Nothing is saved as');
    });
});
