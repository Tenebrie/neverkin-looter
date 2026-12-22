import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Connection } from '../../src/net/connection.ts';
import type { ServerMessage } from '../../src/net/protocol.ts';
import type { Game } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import type { JsonRecord } from '../../src/server/migrations/allMigrations.ts';
import { createSaveFile } from '../../src/server/saveFile.ts';
import type { Content } from '../../src/sim/content.ts';
import type { Item } from '../../src/sim/items.ts';
import type { SavedCharacter, SavedItem, SavedWorld } from '../../src/sim/savedGame.ts';
import type { Actor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const stats = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, skills: [] };
const slot = (name: string, takes: string) => ({
    ...{ name, label: name, takes, at: { x: 0, y: 0 } },
    size: { width: 2, height: 2 },
});
const body = {
    slots: [slot('head', 'head'), slot('left', 'hand'), slot('right', 'hand')],
    size: { width: 6, height: 2 },
};
const piece = { icon: '', shape: ['##'] };
const affix = { kind: 'prefix', rollsOn: ['head'], tiers: [{ level: 1, min: 1, max: 9 }] } as const;

/** Fixed content, so that the live game can change without these tests. */
const content = {
    room: { width: 40, height: 40 },
    actors: {
        novice: { ...stats, team: 'players', body },
        hero: { ...stats, team: 'players', body, wears: ['cap'] },
        mage: { ...stats, team: 'players', body },
    },
    items: {
        cap: { ...piece, name: 'Cap', wornOn: 'head' },
        pike: { ...piece, name: 'Pike', wornOn: 'hand', fills: 2 },
        crown: { ...piece, name: 'Crown', wornOn: 'head', react: {} },
    },
    affixes: {
        sturdy: { ...affix, name: 'Sturdy', family: 'a', stats: (value) => ({ health: value }) },
        counting: { ...affix, name: 'Counting', family: 'b', state: { count: 0, seen: [] } },
        fleeting: { ...affix, name: 'F', family: 'c', state: { count: 0 }, transient: true },
    },
    skills: {},
    classes: ['hero', 'mage'],
    levels: { thresholds: [100, 300], worth: { ordinary: 1, ranks: {} } },
    rift: {
        portal: { kind: 'gate', position: { x: 8, y: 0 } },
        ...{ arrival: { x: 8, y: 4 }, exit: 'gate', closeDelay: 2, levels: { highest: 3 } },
        generate: () => ({
            dungeon: {
                ...{ origin: { x: 1000, y: 1000 }, cell: 4, rows: ['####', '#..#', '####'] },
                entrance: { x: 1006, y: 1006 },
            },
            ...{ props: [], monsters: [] },
            boss: { kind: 'boss', position: { x: 1010, y: 1006 } },
        }),
    },
    entities: { gate: { reach: 1 } },
} satisfies Content;
const played: Content = {
    ...content,
    actors: { ...content.actors, boss: { ...stats, team: 'monsters', think: () => undefined } },
};

let folder: string;
let path: string;
let logged: string[];
beforeEach(() => {
    folder = mkdtempSync(joinPath(tmpdir(), 'saves-'));
    path = joinPath(folder, 'play.json');
    logged = [];
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** Starts a server that goes on from the file, as if after a restart. */
const start = (its: Content = played): Game => {
    const file = createSaveFile(path, { log: (line) => logged.push(line) });
    return createGame(its, 'novice', () => 5, strictHost, undefined, undefined, {}, file);
};

function join(game: Game, key?: string, window?: number) {
    let receive: (data: string) => void = () => {};
    let close = () => {};
    const told: ServerMessage[] = [];
    const connection: Connection = {
        send(data) {
            if (typeof data === 'string') told.push(JSON.parse(data) as ServerMessage);
        },
        close: () => close(),
        onMessage: (handler) => (receive = handler),
        onClose: (handler) => (close = handler),
    };
    game.join(connection, key, window);
    let id = 0;
    const answer = (line: string) => {
        id++;
        receive(JSON.stringify({ type: 'command', id, line, aim: { x: 0, y: 0 } }));
        const last = told.filter((one) => one.type === 'answer').find((one) => one.id === id);
        return { text: last?.lines.join('\n') ?? '', failed: last?.failed === true };
    };
    return {
        told,
        run(line: string) {
            const { text, failed } = answer(line);
            expect(failed, text).toBe(false);
            return text;
        },
        fail(line: string) {
            const { text, failed } = answer(line);
            expect(failed, text).toBe(true);
            return text;
        },
        choose: (kind: string) => receive(JSON.stringify({ type: 'class', kind })),
        welcome: () => told.find((message) => message.type === 'welcome'),
        actor(): Actor {
            const found = game.world.actors.find(
                ({ id: other }) => other === this.welcome()?.playerId,
            );
            if (!found) throw new Error('No actor');
            return found;
        },
        leave: () => close(),
    };
}

const give = (actor: Actor, item: Item, x: number) => {
    const { bag = [], worn = {} } = actor.inventory ?? {};
    actor.inventory = { worn, bag: [...bag, { item, x, y: 0, turns: 0 }] };
};
interface Written {
    format: number;
    world: SavedWorld;
    players: { key: string; characters: SavedCharacter[] }[];
    leftOver: unknown[];
}
const readFile = () => JSON.parse(readFileSync(path, 'utf8')) as Written;
const writeFile = (save: object) => writeFileSync(path, JSON.stringify(save));
const emptyWorld: SavedWorld = { openRiftLevel: 1, discovered: [], drops: [] };
const createSave = (items: readonly (SavedItem | JsonRecord)[], world: object = emptyWorld) => ({
    ...{ format: 1, world },
    players: [{ key: 'me', characters: [{ class: 'hero', experience: 120, items }] }],
    leftOver: [],
});
/** Without their ids, which are new in every world. */
const withoutIds = (value: unknown): unknown =>
    JSON.parse(
        JSON.stringify(value, (name, part: unknown) =>
            name === 'id' && typeof part === 'number' ? undefined : part,
        ),
    );

describe('a character', () => {
    it('comes back after a restart, with affixed items, a unique and what affixes remember', () => {
        const game = start();
        const first = join(game, 'me');
        expect(first.welcome()).toEqual({ type: 'welcome', playerId: first.actor().id, window: 1 });
        first.choose('hero');
        const actor = first.actor();
        actor.experience = 140.5;
        actor.position = { x: 9, y: 9 };
        const id = game.world.nextId++;
        const cap: Item = {
            ...{ id, kind: 'cap', level: 3, name: 'Grim Lid' },
            affixes: [
                { id: 'sturdy', value: 5.25 },
                { id: 'counting', value: 2 },
                { id: 'fleeting', value: 1 },
            ],
            state: {
                version: 7,
                affixes: { counting: { count: 4, seen: [1] }, fleeting: { count: 2 } },
            },
        };
        const pike: Item = { id: game.world.nextId++, kind: 'pike' };
        actor.inventory = { bag: [], worn: { head: cap, left: pike, right: pike } };
        give(actor, { id: game.world.nextId++, kind: 'crown', level: 2 }, 4);
        actor.inventory.held = { id: game.world.nextId++, kind: 'cap' };
        actor.health = 3;
        const { worn } = structuredClone(actor.inventory);
        game.save();

        const back = join(start(), 'me');
        expect(back.welcome()).toMatchObject({ window: 1, isBack: true });
        expect(back.actor()).toMatchObject({
            ...{ kind: 'hero', experience: 140.5, position: { x: 0, y: 0 } },
            // Full, with what the cap adds.
            health: 15.25,
        });
        const { inventory } = back.actor();
        const lasting = { version: 1, affixes: { counting: { count: 4, seen: [1] } } };
        expect(withoutIds(inventory?.worn)).toEqual(
            withoutIds({ ...worn, head: { ...worn['head'], state: lasting } }),
        );
        expect(inventory?.worn['left']).toBe(inventory?.worn['right']);
        expect(withoutIds(inventory?.bag)).toEqual([
            { item: { kind: 'crown', level: 2 }, x: 4, y: 0, turns: 0 },
            // It was in the hand.
            { item: { kind: 'cap' }, x: 0, y: 0, turns: 0 },
        ]);
    });

    it('is saved when its player leaves, by itself after a change, and only then', async () => {
        const game = start();
        const me = join(game, 'me');
        const you = join(game, 'you');
        me.actor().experience = 10;
        me.leave();
        const experienceOf = (key: string) =>
            readFile().players.find((one) => one.key === key)?.characters[0]?.experience;
        expect(experienceOf('me')).toBe(10);
        you.actor().experience = 20;
        expect(experienceOf('you')).toBe(0);
        for (let i = 0; i < 121; i++) await game.tick();
        expect(experienceOf('you')).toBe(20);
        rmSync(path);
        for (let i = 0; i < 121; i++) await game.tick();
        expect(readdirSync(folder)).not.toContain('play.json');
    });

    it('is not told again what its class starts with, nor given a level', () => {
        writeFile(createSave([]));
        const me = join(start({ ...played, levels: { ...content.levels, start: 3 } }), 'me');
        expect(me.actor()).toMatchObject({ experience: 120, inventory: { bag: [], worn: {} } });
        const other = join(start({ ...played, levels: { ...content.levels, start: 3 } }), 'new');
        expect(other.actor().experience).toBe(300);
    });

    it('keeps more experience than this version has levels for', () => {
        writeFile(createSave([]));
        const game = start({ ...played, levels: { ...content.levels, thresholds: [50] } });
        const me = join(game, 'me');
        me.run('xp 10');
        expect(me.actor().experience).toBe(120);
        me.run('xp -100');
        expect(me.actor().experience).toBe(20);
    });

    it('wears and carries what fits, and the rest lies in the town', () => {
        const caps = Array.from({ length: 37 }, () => ({
            kind: 'cap',
            bag: { x: 0, y: 0, turns: 0 },
        }));
        writeFile(
            createSave([{ kind: 'cap', worn: ['tail'] }, { kind: 'cap', worn: ['head'] }, ...caps]),
        );
        const game = start();
        const { inventory } = join(game, 'me').actor();
        expect(Object.keys(inventory?.worn ?? {})).toEqual(['head']);
        expect(inventory?.bag).toHaveLength(36);
        expect(game.world.drops).toHaveLength(2);
        game.save();
        expect(readFile().world.drops).toHaveLength(2);
    });
});

describe('windows of one browser', () => {
    it('are players of their own, each with the same character every time', () => {
        const game = start();
        const [first, second] = [join(game, 'me'), join(game, 'me')];
        expect([first, second].map((one) => one.welcome()?.window)).toEqual([1, 2]);
        first.actor().experience = 1;
        second.actor().experience = 2;
        game.save();

        // After a restart, whoever is first back asks for its own.
        const later = start();
        expect(join(later, 'me', 2).actor().experience).toBe(2);
        expect(join(later, 'me', 1).actor().experience).toBe(1);
        // A copy of a window asks for one that is taken.
        const third = join(later, 'me', 2);
        expect(third.welcome()).toMatchObject({ window: 3 });
        expect(third.welcome()).not.toHaveProperty('isBack');

        // New windows after all were closed.
        const last = start();
        expect(join(last, 'me').actor().experience).toBe(1);
        expect(join(last, 'me').actor().experience).toBe(2);
    });
});

describe('the world', () => {
    it('keeps discoveries, open rifts and what lies in the town, but not in a rift', () => {
        const game = start();
        const me = join(game, 'me');
        Object.assign(game.world, { discovered: ['crown'], openRiftLevel: 2 });
        me.run('rift 1');
        const at = { from: { x: 0, y: 0 }, droppedAt: 0 };
        const lie = (kind: string, position: { x: number; y: number }, more: object = {}) => {
            const id = game.world.nextId++;
            game.world.drops = [
                ...game.world.drops,
                { id, item: { id, kind, ...more }, position, ...at },
            ];
        };
        lie('cap', { x: 3, y: -4 }, { level: 2, affixes: [{ id: 'sturdy', value: 3 }] });
        lie('pike', { x: 1006, y: 1006 });
        game.save();

        const { world } = start();
        expect(world).toMatchObject({ discovered: ['crown'], openRiftLevel: 2, rift: null });
        expect(withoutIds(world.drops)).toMatchObject([
            {
                item: { kind: 'cap', level: 2, affixes: [{ id: 'sturdy', value: 3 }] },
                position: { x: 3, y: -4 },
            },
        ]);
    });

    it('has rifts open that are open from the start, and never fewer than it had', () => {
        const open = (level: number): Content => ({
            ...played,
            rift: { ...content.rift, levels: { highest: 3, open: level } },
        });
        start(open(2)).save();
        expect(readFile().world.openRiftLevel).toBe(2);
        start(open(1)).save();
        expect(readFile().world.openRiftLevel).toBe(2);
        const fewer = { ...played, rift: { ...content.rift, levels: { highest: 1 } } };
        start(fewer).save();
        expect(readFile().world.openRiftLevel).toBe(2);
    });
});

describe('another version of the game', () => {
    const items = { cap: content.items.cap };
    const older: Content = { ...played, items, affixes: { sturdy: content.affixes.sturdy } };

    it('that lacks an item or affix keeps it, and it comes back', () => {
        const pike = { kind: 'pike', level: 2, worn: ['left', 'right'] };
        const counting = {
            kind: 'cap',
            affixes: [{ id: 'counting', value: 1 }],
            ...{ state: { counting: { count: 9, seen: [] } }, worn: ['head'] },
        };
        const drops = [{ item: { kind: 'crown' }, x: 1, y: 2 }];
        writeFile(createSave([pike, counting], { ...emptyWorld, drops }));
        const game = start(older);
        const me = join(game, 'me');
        expect(Object.keys(me.actor().inventory?.worn ?? {})).toEqual(['head']);
        expect(game.world.drops).toEqual([]);
        me.actor().experience = 200;
        game.save();
        // Also by someone who leaves and comes back in between.
        me.leave();
        join(game, 'me').leave();
        expect(readFile().players[0]?.characters[0]?.items).toHaveLength(2);
        expect(readFile().world.drops).toEqual(drops);

        const later = start();
        const { inventory, experience } = join(later, 'me').actor();
        expect(experience).toBe(200);
        expect(Object.keys(inventory?.worn ?? {}).sort()).toEqual(['head', 'left', 'right']);
        expect(inventory?.worn['head']?.state?.affixes).toEqual({
            counting: { count: 9, seen: [] },
        });
        expect(later.world.drops).toMatchObject([{ item: { kind: 'crown' } }]);
    });

    it('that lacks a class starts another character, and the first comes back', () => {
        writeFile(createSave([{ kind: 'cap' }]));
        const { novice, mage } = content.actors;
        const game = start({ ...played, actors: { novice, mage }, classes: ['mage'] });
        const me = join(game, 'me');
        expect(me.welcome()).not.toHaveProperty('isBack');
        me.choose('mage');
        me.leave();
        const classes = () => readFile().players[0]?.characters.map((one) => one.class);
        expect(classes()).toEqual(['hero', 'mage']);
        expect(join(start(), 'me').actor()).toMatchObject({ kind: 'hero', experience: 120 });
    });

    it('gives fields that affixes remember since then their first values', () => {
        const state = { counting: { count: 'many' }, sturdy: { odd: 1 } };
        const its = [{ id: 'counting', value: 1 }];
        writeFile(createSave([{ kind: 'cap', worn: ['head'], affixes: its, state }]));
        const worn = join(start(), 'me').actor().inventory?.worn['head'];
        expect(worn?.state?.affixes).toEqual({
            counting: { count: 0, seen: [] },
            sturdy: { odd: 1 },
        });
    });
});

describe('damage', () => {
    it('stays small, and what makes no sense stays in the file', () => {
        const odd = [
            { kind: 7 },
            { kind: 'constructor' },
            { kind: 'cap', affixes: [{ id: 'sturdy' }] },
            { kind: 'cap', level: 'high' },
            { kind: 'cap', state: { counting: 5 } },
            'cap',
            null,
        ];
        const save = createSave([...(odd as JsonRecord[]), { kind: 'cap', worn: ['head'] }], {
            openRiftLevel: 'all',
            discovered: ['crown', 3],
            drops: [{ item: { kind: 'cap' }, x: 'far', y: 0 }],
        });
        const players = [
            {
                key: 'odd',
                characters: [
                    { class: 5, items: [] },
                    { class: 'mage', items: [] },
                ],
            },
            ...[17, { key: 'none' }, { key: 'me', characters: [] }],
        ];
        writeFile({ ...save, players: [...players, ...save.players].toReversed() });
        const game = start();
        const [me, other] = [join(game, 'me'), join(game, 'odd')];
        expect(Object.keys(me.actor().inventory?.worn ?? {})).toEqual(['head']);
        expect(me.actor().inventory?.bag).toEqual([]);
        expect(other.actor()).toMatchObject({ kind: 'mage', experience: 0 });
        expect(game.world.discovered).toEqual(['crown']);
        game.save();

        const written = readFile();
        const find = (key: string) => written.players.find((one) => one.key === key);
        expect(find('me')?.characters[0]?.items).toEqual([{ kind: 'cap', worn: ['head'] }, ...odd]);
        expect(find('odd')?.characters[0]).toEqual({ class: 5, items: [] });
        expect(written.players).toHaveLength(5);
        expect(written.world.drops).toEqual([{ item: { kind: 'cap' }, x: 'far', y: 0 }]);
        expect(written.leftOver).toEqual([
            { openRiftLevel: 'all', discovered: ['crown', 3] },
            { class: 'mage', experience: null },
        ]);
    });

    it('to the whole file puts it aside, and a newer one is left alone, and players hear it', () => {
        writeFileSync(path, '{"format": 1, "wor');
        const me = join(start(), 'me');
        expect(logged.join()).toContain("play.json can't be read");
        expect(me.told.map(({ type }) => type)).not.toContain('saveProblem');
        const [aside = ''] = readdirSync(joinPath(folder, 'play/broken'));
        expect(readFileSync(joinPath(folder, 'play/broken', aside), 'utf8')).toBe(
            '{"format": 1, "wor',
        );
        me.leave();
        expect(readFile().players).toHaveLength(1);

        const newer = JSON.stringify({ format: 99, everything: 'else' });
        writeFileSync(path, newer);
        const game = start();
        const again = join(game, 'me');
        expect(again.told).toContainEqual({
            type: 'saveProblem',
            text: expect.stringContaining('from a newer version of the game') as string,
        });
        expect(again.fail('save it')).toContain('newer version');
        expect(again.run('reset')).toContain('Nothing is saved here');
        again.leave();
        game.save();
        expect(readFileSync(path, 'utf8')).toBe(newer);
        // Neither do keys show up where people look.
        expect(logged.join()).not.toMatch(/\bme\b/);
    });
});

describe('the terminal', () => {
    const lastSaves = (client: ReturnType<typeof join>) =>
        client.told.filter((one) => one.type === 'terminal').flatMap((one) => one.saves ?? []);

    it('saves under a name and loads it, for everyone, keeping what it replaces', () => {
        const game = start();
        const [me, you] = [join(game, 'me'), join(game, 'you')];
        me.choose('hero');
        me.run('level 2');
        expect(me.run('save "before the boss"')).toBe('Saved as before the boss');
        expect(lastSaves(you)).toEqual(['before the boss']);
        expect(me.fail('save "before the boss"')).toContain('--replace');
        expect(me.fail('save ../../elsewhere')).toContain('A name has');

        me.run('level 3');
        me.run('give pike');
        you.choose('mage');
        const { id } = me.actor();
        expect(me.fail('load nothing')).toContain('No saved game is called');
        const said = me.run('load "before the boss"');
        const copy = /To go back: load (\S+)$/.exec(said)?.[1] ?? '';
        expect(copy).toMatch(/^before-load-\d{4}-/);
        expect(me.actor()).toMatchObject({ id, kind: 'hero', experience: 100 });
        expect(me.actor().inventory?.bag).toEqual([]);
        expect(you.actor().kind).toBe('novice');
        expect(readFile().players[0]?.characters[0]?.experience).toBe(100);

        me.run(`load ${copy}`);
        expect(me.actor().experience).toBe(300);
        expect(me.actor().inventory?.bag).toMatchObject([{ item: { kind: 'pike' } }]);
        expect(you.actor().kind).toBe('mage');
        me.run('save "before the boss" --replace');
    });

    it('starts over, also for those who are away, and can go back', () => {
        const game = start();
        const [me, away] = [join(game, 'me'), join(game, 'away')];
        away.actor().experience = 50;
        away.leave();
        me.choose('hero');
        me.run('level 3');
        me.run('give pike');
        const copy = /load (before-reset-\S+)$/.exec(me.run('reset'))?.[1] ?? '';
        expect(me.actor()).toMatchObject({ kind: 'hero', experience: 0, inventory: { bag: [] } });
        expect(readFile().players).toHaveLength(1);
        me.run(`load ${copy}`);
        expect(me.actor().experience).toBe(300);
        expect(join(game, 'away').actor().experience).toBe(50);
    });

    it('never uses an id twice', () => {
        const game = start();
        const me = join(game, 'me');
        me.choose('hero');
        me.run('give cap');
        me.run('save it');
        const idOf = () => me.actor().inventory?.bag[0]?.item.id ?? 0;
        const before = idOf();
        me.run('load it');
        expect(idOf()).toBeGreaterThan(before);
    });

    it('says that nothing is saved without a file', () => {
        const game = createGame(played, 'hero', () => 5, strictHost, undefined, undefined, {});
        const me = join(game, 'me');
        for (const line of ['save it', 'load it'])
            expect(me.fail(line)).toContain('Nothing is saved');
        expect(me.run('reset')).toContain('Nothing is saved');
        game.save();
        expect(readdirSync(folder)).toEqual([]);
    });
});
