import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { content } from '../../src/content/gameContent.ts';
import { createGameRecord } from '../../src/server/gameRecord.ts';
import type { JsonRecord } from '../../src/server/migrations/allMigrations.ts';
import { getFormat, migrations } from '../../src/server/migrations/allMigrations.ts';
import type { SaveData } from '../../src/server/saveFormat.ts';
import { readSave, writeSave } from '../../src/server/saveFormat.ts';
import type { Content } from '../../src/sim/content.ts';
import type { Item } from '../../src/sim/items.ts';
import type { SavedCharacter, SavedDrop, SavedItem, SavedWorld } from '../../src/sim/savedGame.ts';
import { createSimulation } from '../../src/sim/simulation.ts';
import type { World } from '../../src/sim/world.ts';
import { createWorld, spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

// `tests/saves` has a real save of every format there ever was. They are never changed or removed.

const folder = join(import.meta.dirname, '../saves');
const samples = readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .sort();
const read = (name: string) => readFileSync(join(folder, name), 'utf8');

/** What was taken out of the game on purpose, and so stays in the file. */
const REMOVED: readonly string[] = [];

/** What was saved about an item, without where it was. */
function describeItem({ kind, level, affixes, name, state }: SavedItem) {
    const described = { kind, level, affixes, name, state };
    return JSON.parse(JSON.stringify(described)) as object;
}
const describeOwned = ({ state, ...item }: Item) =>
    describeItem({
        ...(item as unknown as Omit<SavedItem, 'state'>),
        ...(state && { state: state.affixes }),
    });
/** In any order, as some may lie elsewhere by now. */
const sort = (items: readonly object[]) => items.map((item) => JSON.stringify(item)).sort();

describe.each(samples)('%s', (name) => {
    const { data } = readSave(read(name), migrations);
    const record = createGameRecord(content, data);
    const simulation = createSimulation(content, createWorld(1), strictHost);

    it('comes up to the current format, with everything in it understood', () => {
        expect(data.leftOver).toEqual([]);
        const world = record.getWorld();
        expect(world).toEqual(data.world);
        const unknown = world ? simulation.restoreWorld(world) : [];
        expect(unknown.filter(({ item }) => !REMOVED.includes(item.kind))).toEqual([]);
    });

    const keys = (data.players as { key: string }[]).map(({ key }) => key);
    it.each(keys)('has %s, with everything they had', (key) => {
        const saved = record.findCharacter(key);
        const [raw] = (data.players as unknown as { key: string; characters: SavedCharacter[] }[])
            .filter((player) => player.key === key)
            .flatMap(({ characters }) => characters);
        if (!saved || !raw) throw new Error('No character');
        const actor = spawnActor(...[simulation.world, content, saved.class, { x: 0, y: 0 }], {
            name: saved.name,
            body: saved.body,
            gender: saved.gender,
        });
        const unknown = simulation.restore(actor, saved);
        expect(
            unknown.map(({ kind }) => kind).filter((kind) => !REMOVED.includes(kind)),
            'The game no longer has these. If they were renamed, saves need a migration, see allMigrations.ts. If they were removed on purpose, add them to REMOVED here.',
        ).toEqual([]);
        for (const { affixes = [] } of raw.items)
            for (const { id } of affixes)
                expect(
                    Object.hasOwn(content.affixes, id) || REMOVED.includes(id),
                    `The affix ${id} is gone, see above`,
                ).toBe(true);
        const { kind, experience, inventory } = actor;
        expect({ class: kind, experience }).toEqual({
            class: raw.class,
            experience: raw.experience,
        });
        const { name, body, gender } = actor;
        expect({ name, body, gender }).toEqual({
            ...{ name: raw.name, body: raw.body, gender: raw.gender },
        });
        const { bag = [], worn = {} } = inventory ?? {};
        const owned = [...bag.map(({ item }) => item), ...new Set(Object.values(worn))];
        const known = raw.items.filter((item) => !REMOVED.includes(item.kind));
        expect(sort(owned.map(describeOwned))).toEqual(sort(known.map(describeItem)));
    });
});

/** Every part of it, also those that may be missing. */
type Complete<Type> = Type extends readonly (infer Entry)[]
    ? Complete<Entry>[]
    : Type extends object
      ? { [Part in keyof Required<Type>]: Complete<Exclude<Type[Part], undefined>> }
      : Type;

/** A new part of what is saved doesn't compile until it is here, and then fails the test below. */
const item: Complete<SavedItem> = {
    ...{
        kind: 'cap',
        level: 2,
        name: 'Grim Lid',
        count: 2,
        affixes: [{ id: 'counting', value: 1.5 }],
    },
    ...{ state: { counting: { count: 1 } }, worn: ['head'], bag: { x: 1, y: 2, turns: 0 } },
};
const drop: Complete<SavedDrop> = { item, x: 1.5, y: 2, unidentified: true };
const world: Complete<SavedWorld> = { openRiftLevel: 2, discovered: ['crown'], drops: [drop] };
const character: Complete<SavedCharacter> = {
    ...{ id: 'first', name: 'Wren', class: 'hero', body: 'human', gender: 'nonbinary' },
    ...{ experience: 1.5, skills: { dodge: 'roll' }, items: [item] },
    lootQueue: [{ kind: 'cap', affixes: [{ id: 'counting' }, { family: 'a' }] }],
};

type Shape = string | { [part: string]: Shape } | Shape[];

const isParts = (shape: Shape): shape is Record<string, Shape> =>
    typeof shape === 'object' && !Array.isArray(shape);

function mergeShapes(a: Shape, b: Shape): Shape {
    if (!isParts(a) || !isParts(b)) return a;
    const names = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    return Object.fromEntries(
        names.map((name) => [
            name,
            mergeShapes(a[name] ?? b[name] ?? '', b[name] ?? a[name] ?? ''),
        ]),
    );
}

/** The names and types in some data. The entries of a list count as one with the parts of all. */
function describeShape(value: unknown, part = ''): Shape {
    // Its parts are named after affixes, and each has its own.
    if (part === 'state') return 'state';
    // Its parts are named after slots, of which any may be empty.
    if (part === 'skills') return 'skills';
    // Those on the ground are like those that players have, but for where they are.
    if (part === 'item') return 'item';
    if (Array.isArray(value)) {
        const [first, ...others] = value.map((entry) => describeShape(entry));
        return first === undefined ? [] : [others.reduce(mergeShapes, first)];
    }
    if (typeof value !== 'object' || value === null) return typeof value;
    return Object.fromEntries(
        Object.entries(value)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([name, its]) => [name, describeShape(its, name)]),
    );
}

const format = getFormat(migrations);
const HELP = `What is saved has changed. Saves of format ${format} already exist, so this needs a new one:
1. Add a migration to src/server/migrations, named to${format + 1} and what it is for, and list it in allMigrations.ts. That raises the format.
2. Save a game with the new version, with affixed items, a unique, an affix with state, and items on the ground, one of them unidentified.
3. Commit it as tests/saves/format${format + 1}.json, with made-up player keys. Leave the older samples as they are.`;

describe('the format', () => {
    it('has a sample of every version', () => {
        const wanted = Array.from({ length: format }, (_, index) => `format${index + 1}.json`);
        expect([...samples].sort(), HELP).toEqual(wanted.sort());
    });

    const sample = () => describeShape(JSON.parse(read(`format${format}.json`)));

    it('is still the one of the newest sample, by its types', () => {
        const everything: Record<Exclude<keyof SaveData, 'extra'>, unknown> = {
            world,
            players: [{ key: 'me', characters: [character] }],
            leftOver: [],
        };
        expect(
            describeShape({ migrations: migrations.map(({ name }) => name), ...everything }),
            HELP,
        ).toEqual(sample());
    });

    it('is still the one of the newest sample, by what a game writes', () => {
        const record = createGameRecord(fixed);
        const { counting } = fixed.affixes ?? {};
        const cap = (id: number): Item => ({
            ...{ id, kind: 'cap', level: 2, name: 'Grim Lid', count: 2 },
            affixes: [{ id: 'counting', value: 1.5 }],
            state: { version: 1, affixes: { counting: { ...counting?.state } } },
        });
        record.recordPlayer('me', 'first', {
            ...{ kind: 'hero', experience: 1.5 },
            ...{
                name: 'Wren',
                body: 'human',
                gender: 'nonbinary',
                chosenSkills: { dodge: 'roll' },
            },
            lootQueue: [{ kind: 'cap', affixes: [{ id: 'counting' }, { family: 'a' }] }],
            inventory: { worn: { head: cap(1) }, bag: [{ item: cap(2), x: 0, y: 0, turns: 0 }] },
        });
        const position = { x: 1, y: 1 };
        const played: World = {
            ...createWorld(1),
            ...{ completedRiftLevel: 1, discovered: ['crown'] },
            drops: [
                {
                    ...{ id: 3, item: cap(3), position, from: position, droppedAt: 0 },
                    unidentified: { shape: ['#'] },
                },
            ],
        };
        record.recordWorld(played);
        const written = JSON.parse(writeSave(record.toData(), migrations)) as JsonRecord;
        expect(describeShape(written), HELP).toEqual(sample());
    });
});

const fixed: Content = {
    room: { width: 40, height: 40 },
    actors: {},
    skills: {},
    affixes: {
        counting: {
            ...{ name: 'Counting', kind: 'prefix', family: 'a', rollsOn: { head: 'any' } },
            ...{ tiers: [{ level: 1, min: 1, max: 1 }], state: { count: 1 } },
        },
    },
};
