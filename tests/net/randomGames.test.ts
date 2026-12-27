import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Connection } from '../../src/net/connection.ts';
import type { ClientMessage, ServerMessage } from '../../src/net/protocol.ts';
import { createGame } from '../../src/server/game.ts';
import { createSaveFile } from '../../src/server/saveFile.ts';
import type { Content } from '../../src/sim/content.ts';
import type { ByHand, Inventory, ItemAction } from '../../src/sim/inventory.ts';
import { addToBag, EMPTY_INVENTORY } from '../../src/sim/inventory.ts';
import type { Item } from '../../src/sim/items.ts';
import type { Vec2 } from '../../src/sim/world.ts';
import type { Actor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';
import { createDice, getSeeds } from '../support/randomRuns.ts';

const stats = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, skills: [] };
const slot = (name: string, takes: string) => ({
    ...{ name, label: name, takes, at: { x: 0, y: 0 } },
    size: { width: 2, height: 2 },
});
const size = { width: 6, height: 2 };
const body = { slots: [slot('head', 'head'), slot('left', 'hand'), slot('right', 'hand')], size };
const affix = {
    kind: 'prefix',
    rollsOn: { head: 'any' },
    tiers: [{ level: 1, min: 1, max: 9 }],
} as const;
const person = { ...stats, team: 'players', respawnTime: 1 } as const;
const actors = {
    novice: { ...person, body },
    hero: { ...person, body, wears: ['hat'] },
    mage: { ...person, body: { slots: [slot('head', 'head')], size } },
    boss: { ...stats, team: 'monsters', think: () => undefined },
} satisfies Content['actors'];
const items = {
    hat: { icon: '', shape: ['#'], name: 'Hat', wornOn: 'head' },
    cap: { icon: '', shape: ['##', '##'], name: 'Cap', wornOn: 'head', drop: 1 },
    pike: { icon: '', shape: ['####', '####'], name: 'Pike', wornOn: 'hand', fills: 2 },
} satisfies Content['items'];
const affixes = {
    sturdy: { ...affix, name: 'Sturdy', family: 'a', stats: (value) => ({ health: value }) },
    counting: { ...affix, name: 'Counting', family: 'b', state: { count: 0, seen: [] } },
} satisfies Content['affixes'];

const shop = 'market';
const trade = {
    // Every affix doubles it, so that the wrong price is noticed.
    worth: { base: 3, affix: { worst: 2, average: 2, best: 2 }, unique: 0 },
    shops: {
        [shop]: {
            name: 'Market',
            stock: {
                sells: () => true,
                count: 4,
                rarities: { common: 1, magic: 1, rare: 0, legendary: 0 },
                markup: 2,
            },
        },
    },
} satisfies Content['trade'];
/** What a shop pays, worked out here once more. */
const getWorth = ({ level, affixes = [] }: Item) =>
    // What someone starts with.
    level === undefined
        ? 0
        : Math.round(([3, 6, 12][affixes.length] ?? NaN) * 2 ** ((level - 1) / 10));

const getStockPrice = ({ level = 1, affixes = [] }: Item) =>
    Math.round(([3, 6, 12][affixes.length] ?? NaN) * 2 ** ((level - 1) / 10) * 2);

const full: Content = {
    room: { width: 40, height: 40, entities: [{ kind: 'clerk', position: { x: 0, y: -8 } }] },
    ...{ actors, items, affixes, trade },
    skills: {},
    // Nobody gets a level, so that experience can tell characters apart.
    levels: { thresholds: [1e9, 1e10], worth: { ordinary: 1, ranks: {} } },
    rift: {
        portal: { kind: 'gate', position: { x: 8, y: 0 } },
        ...{ arrival: { x: 8, y: 4 }, exit: 'gate', closeDelay: 1, levels: { highest: 3 } },
        generate: () => ({
            dungeon: {
                ...{ origin: { x: 1000, y: 1000 }, cell: 4, rows: ['####', '#..#', '####'] },
                entrance: { x: 1006, y: 1006 },
            },
            ...{ props: [], monsters: [] },
            boss: { kind: 'boss', position: { x: 1010, y: 1006 } },
        }),
    },
    entities: {
        gate: { reach: 1 },
        // Keeps the lockers and a shop, in reach from everywhere in the town.
        clerk: {
            reach: 100,
            interact: {
                ...{ name: 'Clerk', greeting: 'Yes?' },
                offers: [
                    { label: 'Open', opens: 'locker' },
                    { label: 'Trade', opens: 'shop', shop },
                ],
            },
        },
    },
};
/** Another version of the game, which lacks a class, a kind of item and an affix. */
const reduced: Content = {
    ...full,
    actors: { novice: actors.novice, mage: actors.mage, boss: actors.boss },
    items: { hat: items.hat, cap: items.cap },
    affixes: { sturdy: affixes.sturdy },
};
const isInRift = ({ x, y }: Vec2) => x >= 1000 && y >= 1000;

const STEPS = 160;
const MAX_WINDOWS = 4;
const MINUTE_MS = 60 * 1000;

/** What an item is, whatever its place, to compare one in a file with what it should be. */
const describeItem = (item: object) =>
    JSON.stringify(
        Object.entries(item)
            .filter(([part]) => !['id', 'worn', 'bag'].includes(part))
            .sort(([a], [b]) => (a < b ? -1 : 1)),
    );

/** Every item with a name in a file, wherever it is. Fails if one is there twice. */
function readItems(path: string, story: string): Map<string, string> {
    const found = new Map<string, string>();
    const search = (value: unknown) => {
        if (typeof value !== 'object' || value === null) return;
        if ('kind' in value && 'name' in value && typeof value.name === 'string') {
            expect(found.has(value.name), `${value.name} is there twice after ${story}`).toBe(
                false,
            );
            found.set(value.name, describeItem(value));
        } else Object.values(value).forEach(search);
    };
    search(JSON.parse(readFileSync(path, 'utf8')));
    return found;
}

/** All the scrap in a file, of everyone together. */
const readScrap = (path: string): number =>
    (JSON.parse(readFileSync(path, 'utf8')) as { players: { scrap?: number }[] }).players.reduce(
        (sum, { scrap = 0 }) => sum + scrap,
        0,
    );

let folder: string;
beforeEach(() => (folder = mkdtempSync(joinPath(tmpdir(), 'random-games-'))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

function createRandomGame(seed: number) {
    const { roll, isOneIn, pick } = createDice(seed);
    const path = joinPath(folder, 'play.json');
    let time = Date.UTC(2026, 0, 1);
    let content = full;
    const start = () => {
        const file = createSaveFile(path, { log() {}, now: () => new Date(time) });
        return createGame(content, 'novice', () => 5, strictHost, undefined, undefined, {}, file);
    };
    let game = start();
    /** What has been done so far, for whoever has to find out why it failed. */
    const trail: string[] = [];
    const getStory = () => trail.join(', ');
    /** For names, messages and pages. */
    let count = 0;

    // ---- Players

    const connect = (key: string, page: string, window: number | undefined) => {
        const told: ServerMessage[] = [];
        let isOpen = true;
        let onClose = () => {};
        let receive: (data: string) => void = () => {};
        const connection: Connection = {
            send(data) {
                if (typeof data === 'string') told.push(JSON.parse(data) as ServerMessage);
            },
            close() {
                isOpen = false;
                onClose();
            },
            onMessage: (handler) => (receive = handler),
            onClose: (handler) => (onClose = handler),
        };
        game.join(connection, key, { page, ...(window !== undefined && { window }) });
        const send = (message: ClientMessage) => receive(JSON.stringify(message));
        return {
            ...{ key, page, told, send },
            /** Which character it plays, see `checkPlayers`. */
            character: undefined as number | undefined,
            isOpen: () => isOpen,
            leave: () => connection.close(),
            actor(): Actor {
                const id = told.find((message) => message.type === 'welcome')?.playerId;
                const actor = game.world.actors.find((other) => other.id === id);
                if (!actor) throw new Error(`A window has no actor after ${getStory()}`);
                return actor;
            },
            /** Runs a line in the terminal, which has to work. */
            run(line: string) {
                const id = ++count;
                send({ type: 'command', id, line, aim: { x: 0, y: 0 } });
                const answer = told.find((one) => one.type === 'answer' && one.id === id);
                const text = `${line} after ${getStory()}: ${JSON.stringify(answer)}`;
                expect(answer, text).not.toHaveProperty('failed');
            },
            act: (item: ItemAction) =>
                send({
                    ...{ type: 'input', seq: ++count },
                    input: { move: { x: 0, y: 0 }, aim: { x: 1, y: 1 }, item },
                }),
        };
    };
    type Window = ReturnType<typeof connect>;
    let windows: Window[] = [];
    let characters = 0;

    /** Whoever plays must have an actor and a character of their own. Experience marks each. */
    const checkPlayers = () => {
        windows = windows.filter((one) => one.isOpen());
        const played = new Set<number>();
        for (const one of windows) {
            const actor = one.actor();
            actor.experience ||= ++characters;
            one.character = actor.experience;
            played.add(actor.experience);
        }
        expect(played.size, `Two play one character after ${getStory()}`).toBe(windows.length);
        const present = game.world.actors.filter(({ kind }) => kind !== 'boss');
        expect(present, `Someone is left behind after ${getStory()}`).toHaveLength(windows.length);
    };

    // ---- Items

    /** Every item that there should be, by its name. */
    let expected = new Map<string, string>();
    /** Those that lay in a rift, which are gone once it closes. */
    let atRisk = new Set<string>();
    const getNamesInRift = () =>
        game.world.rift
            ? game.world.drops
                  .filter(({ position }) => isInRift(position))
                  .flatMap(({ item }) => item.name ?? [])
            : [];
    const forgetRift = () => {
        for (const name of getNamesInRift()) {
            expected.delete(name);
            atRisk.delete(name);
        }
    };

    /** How much scrap everyone has together. */
    let scrap = 0;
    /** What is or was on a shelf, by name: what it is, and what it takes to get it. */
    let onShelves = new Map<string, { item: string; price: number }>();
    /** What was last paid for each thing that was bought, by name. */
    const paid = new Map<string, number>();
    const listShelves = () =>
        Object.values(game.world.accounts ?? {}).flatMap(({ shelves }) => shelves[shop] ?? []);

    /** Follows what was bought and sold since the last time, by where things are now. */
    const checkTrades = (saved: ReadonlyMap<string, string>) => {
        const shelved = new Set<string>();
        for (const { item, from, price } of listShelves()) {
            const { name } = item;
            if (name === undefined) continue;
            const isTwice = saved.has(name) || shelved.has(name);
            expect(isTwice, `${name} is there twice after ${getStory()}`).toBe(false);
            shelved.add(name);
            const known = expected.get(name);
            if (from !== 'player' || known === undefined) continue;
            // What it is worth, or what someone just paid for it.
            expect([getWorth(item), paid.get(name)]).toContain(price);
            scrap += price;
            expected.delete(name);
            atRisk.delete(name);
            onShelves.set(name, { item: known, price });
        }
        for (const [name, { item, price }] of onShelves) {
            if (!saved.has(name)) continue;
            scrap -= price;
            paid.set(name, price);
            onShelves.delete(name);
            expected.set(name, item);
        }
        expect(readScrap(path), `The scrap doesn't add up after ${getStory()}`).toBe(scrap);
    };

    const checkItems = () => {
        game.save();
        const saved = readItems(path, getStory());
        checkTrades(saved);
        const inRift = new Set(getNamesInRift());
        for (const [name, item] of expected) {
            if (inRift.has(name)) {
                expect(saved.has(name), `${name} is saved in a rift after ${getStory()}`).toBe(
                    false,
                );
                atRisk.add(name);
            } else if (saved.has(name)) {
                atRisk.delete(name);
                expect(saved.get(name), `${name} has changed after ${getStory()}`).toBe(item);
            } else {
                expect(atRisk.has(name), `${name} is lost after ${getStory()}`).toBe(true);
                atRisk.delete(name);
                expected.delete(name);
            }
        }
        for (const name of saved.keys())
            expect(expected.has(name), `${name} came back after ${getStory()}`).toBe(true);
    };
    const check = () => {
        checkPlayers();
        checkItems();
    };

    const createItem = (): Item => {
        const isFull = content === full;
        const name = `item ${++count}`;
        const item: Item = {
            ...{ id: game.world.nextId++, name, level: 1 + roll(3) },
            kind: isFull && isOneIn(2) ? 'pike' : 'cap',
            affixes: [
                { id: 'sturdy', value: 1 + roll(9) / 4, ...(isOneIn(2) && { tier: 3 }) },
                ...(isFull ? [{ id: 'counting', value: 2 }] : []),
            ],
            ...(isFull && {
                state: { version: 1, affixes: { counting: { count: roll(9), seen: [1] } } },
            }),
            ...(isOneIn(2) && { extra: { sockets: [roll(9)] } }),
        };
        const { extra, state, ...rest } = item;
        expected.set(
            name,
            describeItem({ ...rest, ...extra, ...(state && { state: state.affixes }) }),
        );
        return item;
    };
    const fillBag = (inventory: Inventory): Inventory => {
        const more = addToBag(content, inventory, { id: game.world.nextId++, kind: 'hat' });
        return more ? fillBag(more) : inventory;
    };

    // ---- What can happen

    /** Set while the server is in the middle of a tick, which is when most messages arrive. */
    let ticking: Promise<unknown> | undefined;
    const finishTick = async () => {
        await ticking;
        ticking = undefined;
    };

    /** For those that need someone who plays. */
    const events: Readonly<Record<string, (one: Window) => unknown>> = {
        leave: (one) => one.leave(),
        async takeOver(one) {
            const { character } = one;
            const known = one.told.findLast((message) => message.type === 'window')?.number;
            const next = connect(one.key, one.page, isOneIn(3) ? 1 + roll(4) : known);
            windows.push(next);
            // What the last connection still says counts no longer.
            if (isOneIn(2)) one.send({ type: 'class', kind: 'mage' });
            if (isOneIn(2))
                one.send({ type: 'command', id: ++count, line: 'give cap', aim: { x: 0, y: 0 } });
            await finishTick();
            expect(one.isOpen()).toBe(false);
            expect(one.told.at(-1)).toEqual({ type: 'replaced' });
            const text = `Took over another character after ${getStory()}`;
            expect(next.actor().experience, text).toBe(character);
            if (isOneIn(2)) one.leave();
        },
        async find(one) {
            await finishTick();
            const actor = one.actor();
            const item = createItem();
            const inventory = actor.inventory ?? EMPTY_INVENTORY;
            const at = { position: { ...actor.position }, from: { ...actor.position } };
            if (inventory.held || isOneIn(4)) {
                const drop = { id: item.id, item, ...at, droppedAt: 0 };
                game.world.drops = [...game.world.drops, drop];
                return;
            }
            actor.inventory = { ...inventory, held: item };
            if (isOneIn(3)) return;
            const where = pick(['head', 'left']) ?? 'head';
            one.act(isOneIn(3) ? { type: 'wear', slot: where } : { type: 'stow' });
            await game.tick();
        },
        async useItem(one) {
            await finishTick();
            const actor = one.actor();
            const carried = pick(actor.inventory?.bag ?? [])?.item.id;
            const drop = pick(game.world.drops);
            const stored = pick(game.world.accounts?.[actor.account ?? -1]?.locker ?? [])?.item.id;
            const spot = { x: roll(12), y: roll(12), turns: pick([0, 1, 2, 3] as const) ?? 0 };
            const action = pick<ItemAction | undefined>([
                { type: 'stow' },
                { type: 'drop', towards: { x: 20, y: 0 } },
                { type: 'put', into: 'locker', spot },
                { type: 'put', into: 'bag', spot },
                carried === undefined ? undefined : { type: 'move', item: carried },
                stored === undefined ? undefined : { type: 'move', item: stored },
                stored === undefined ? undefined : { type: 'take', item: stored },
                carried === undefined ? undefined : { type: 'equip', item: carried },
                carried === undefined ? undefined : { type: 'take', item: carried },
                { type: 'wear', slot: pick(['head', 'left', 'right']) ?? 'head' },
                { type: 'unequip', slot: pick(['head', 'left']) ?? 'head' },
                drop && { type: 'pickUp', drop: drop.id, toHand: true },
                drop && { type: 'pickUp', drop: drop.id },
            ]);
            if (drop && action?.type === 'pickUp') actor.position = { ...drop.position };
            if (action) one.act(action);
            ticking = game.tick();
            if (isOneIn(5)) one.leave();
            if (isOneIn(4)) game.save();
        },
        async trade(one) {
            await finishTick();
            const actor = one.actor();
            const { account = -1 } = actor;
            // What the terminal gave gets a name, by which it can be followed.
            const follow = (item: Item): Item => {
                if (item.name !== undefined || item.level === undefined) return item;
                const named = { ...item, name: `item ${++count}` };
                expected.set(named.name, describeItem(named));
                return named;
            };
            if (actor.inventory) {
                const { bag, held } = actor.inventory;
                actor.inventory = {
                    ...actor.inventory,
                    bag: bag.map((placed) => ({ ...placed, item: follow(placed.item) })),
                    ...(held && { held: follow(held) }),
                };
            }
            const { inventory } = actor;
            const own = game.world.accounts?.[account];
            if (!own) throw new Error(`Someone has no account after ${getStory()}`);
            const carried = pick([
                ...(inventory?.bag ?? []).map(({ item }) => item),
                ...(inventory?.held ? [inventory.held] : []),
            ]);
            const wanted = pick(own.shelves[shop] ?? []);
            if (carried && (isOneIn(2) || !wanted))
                one.act({ type: 'sell', item: carried.id, shop });
            else if (wanted) {
                const { item, from, price } = wanted;
                // Starting gear has no name, and costs nothing either way.
                if (item.name === undefined && item.level !== undefined) {
                    // The stock gets a name, by which it can be followed.
                    const named = { ...item, name: `item ${++count}` };
                    expect({ from, price }).toEqual({ from: 'shop', price: getStockPrice(item) });
                    onShelves.set(named.name, { item: describeItem(named), price });
                    const shelf = (own.shelves[shop] ?? []).map((other) =>
                        other === wanted ? { ...other, item: named } : other,
                    );
                    const now = { ...own, shelves: { ...own.shelves, [shop]: shelf } };
                    game.world.accounts = { ...game.world.accounts, [account]: now };
                }
                const byHand: ByHand[] = [
                    { type: 'put', into: 'bag', spot: { x: roll(12), y: roll(6), turns: 0 } },
                    { type: 'wear', slot: 'head' },
                ];
                const to = pick(['bag' as const, ...byHand]) ?? 'bag';
                one.act({ type: 'buy', item: item.id, shop, to });
            }
            ticking = game.tick();
            if (isOneIn(5)) one.leave();
        },
        async dieOrChangeClass(one) {
            await finishTick();
            if (isOneIn(2)) one.actor().health = 0;
            else one.send({ type: 'class', kind: pick(['hero', 'mage']) ?? 'mage' });
        },
        async travel(one) {
            await finishTick();
            check();
            if (isOneIn(3)) {
                one.send({ type: 'command', id: ++count, line: 'home', aim: { x: 0, y: 0 } });
                return;
            }
            // A new rift takes the place of the last one, with what lies there.
            forgetRift();
            one.send({ type: 'command', id: ++count, line: 'rift 1', aim: { x: 0, y: 0 } });
        },
        async holdWithFullBag(one) {
            await finishTick();
            const actor = one.actor();
            let inventory = fillBag(actor.inventory ?? EMPTY_INVENTORY);
            const taken = inventory.bag.find(({ item }) => item.name !== undefined);
            if (!inventory.held && taken) {
                const bag = inventory.bag.filter((other) => other !== taken);
                inventory = { ...fillBag({ ...inventory, bag }), held: taken.item };
            }
            actor.inventory = inventory;
            if (inventory.held && isOneIn(2)) one.leave();
        },
        async reset(one) {
            await finishTick();
            check();
            one.run('reset');
            expected = new Map();
            atRisk = new Set();
            onShelves = new Map();
            scrap = 0;
        },
        async save(one) {
            await finishTick();
            check();
            one.run(`save kept${++count}`);
        },
        async load(one) {
            await finishTick();
            check();
            const copies = ['named', 'older', 'daily']
                .map((name) => joinPath(folder, 'play', name))
                .filter((copiesFolder) => existsSync(copiesFolder))
                .flatMap((copiesFolder) =>
                    readdirSync(copiesFolder)
                        .sort()
                        .map((file) => ({ file, at: joinPath(copiesFolder, file) })),
                );
            const copy = pick(copies);
            if (!copy) return;
            const items = readItems(copy.at, getStory());
            const kept = readScrap(copy.at);
            one.run(`load ${copy.file.replace('.json', '')}`);
            [expected, atRisk] = [items, new Set()];
            onShelves = new Map();
            scrap = kept;
        },
    };
    const join = () => {
        if (windows.length >= MAX_WINDOWS) return;
        const window = roll(5);
        const key = pick(['me', 'you']) ?? 'me';
        windows.push(connect(key, `page ${++count}`, window === 0 ? undefined : window));
    };
    const restart = async () => {
        await finishTick();
        windows = windows.filter((one) => one.isOpen());
        // What is on a shelf is gone then.
        check();
        onShelves = new Map();
        forgetRift();
        if (isOneIn(2)) for (const one of windows) one.leave();
        windows = [];
        content = isOneIn(2) ? full : reduced;
        game = start();
        time += roll(3) * 7 * 60 * MINUTE_MS;
    };
    const wait = () => {
        time += 11 * MINUTE_MS;
    };

    /** How often each of them happens, compared with the others. */
    const odds: Readonly<Record<string, number>> = {
        ...{ join: 6, restart: 2, wait: 2, leave: 2, takeOver: 6, find: 8, useItem: 10 },
        ...{ trade: 10 },
        ...{ dieOrChangeClass: 2, travel: 4, holdWithFullBag: 2, reset: 1, save: 2, load: 2 },
    };
    const hat = Object.entries(odds).flatMap(([name, times]) => Array<string>(times).fill(name));

    return {
        /** Lets something happen, and checks that everything is still there, once. */
        async step() {
            const name = pick(hat) ?? 'wait';
            const isDuringTick = isOneIn(3);
            trail.push(isDuringTick ? `${name} during a tick` : name);
            if (isDuringTick) ticking = game.tick();
            const one = pick(windows);
            if (name === 'join') join();
            else if (name === 'restart') await restart();
            else if (name === 'wait') wait();
            else if (one) await events[name]?.(one);
            await finishTick();
            check();
        },
        trail,
    };
}

it.each(getSeeds(4))('a random game loses and doubles nothing, seed %i', async (seed) => {
    const game = createRandomGame(seed);
    for (let step = 0; step < STEPS; step++) await game.step();
});
