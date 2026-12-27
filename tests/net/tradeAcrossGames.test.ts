import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Connection } from '../../src/net/connection.ts';
import type { ServerMessage } from '../../src/net/protocol.ts';
import { createGame } from '../../src/server/game.ts';
import { createSaveFile } from '../../src/server/saveFile.ts';
import type { Content } from '../../src/sim/content.ts';
import { rollBet } from '../../src/sim/gambling.ts';
import { createRng } from '../../src/sim/rng.ts';
import { strictHost } from '../support/host.ts';
import { play } from '../support/playInGame.ts';

const piece = { icon: '', shape: ['##'], wornOn: 'head', drop: 1 } as const;
const shop = 'hatter';
/** Fixed content, so that the live game can change without these tests. */
const content: Content = {
    room: { width: 40, height: 40, entities: [{ kind: 'hatter', position: { x: 0, y: -3 } }] },
    actors: {
        boss: {
            radius: 0.5,
            moveSpeed: 5,
            acceleration: 50,
            maxHealth: 10,
            skills: [],
            team: 'monsters',
        },
    },
    classes: {
        mage: {
            ...{ name: 'Mage', team: 'players', skills: [], bodies: ['small'] },
            look: { color: 0xffffff, light: { color: 0xffffff, intensity: 1, range: 1 } },
        },
    },
    bodies: {
        small: {
            ...{ radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, height: 2 },
            ...{ slots: [], size: { width: 1, height: 1 }, name: 'Small' },
        },
    },
    items: { cap: { ...piece, name: 'Cap' } },
    skills: {},
    entities: {
        gate: { reach: 1 },
        hatter: {
            reach: 6,
            interact: {
                ...{ name: 'Hatter', greeting: 'Yes?' },
                offers: [{ label: 'Hats?', opens: 'shop', shop }],
            },
        },
    },
    rift: {
        portal: { kind: 'gate', position: { x: 12, y: 0 } },
        ...{ arrival: { x: 1, y: 1 }, exit: 'gate', closeDelay: 1, levels: { highest: 3 } },
        generate: () => ({
            dungeon: {
                ...{ origin: { x: 1000, y: 1000 }, cell: 4, rows: ['####', '#..#', '####'] },
                entrance: { x: 1006, y: 1006 },
            },
            ...{ props: [], monsters: [] },
            boss: { kind: 'boss', position: { x: 1010, y: 1006 } },
        }),
    },
    trade: {
        worth: { base: 10, affix: { worst: 2, average: 2, best: 2 }, unique: 0 },
        shops: {
            [shop]: {
                name: 'Hats',
                stock: {
                    sells: () => true,
                    count: 2,
                    rarities: { common: 1, magic: 0, rare: 0, legendary: 0 },
                    markup: 3,
                },
            },
        },
    },
};

let folder: string;
beforeEach(() => (folder = mkdtempSync(joinPath(tmpdir(), 'town-trade-'))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));
const start = () => {
    const file = createSaveFile(joinPath(folder, 'play.json'), { log() {} });
    return createGame(content, undefined, () => 5, strictHost, undefined, undefined, {}, file);
};
type Game = ReturnType<typeof start>;
type One = ReturnType<typeof play>;
const pay = (game: Game, one: One, scrap: number) => {
    const { account = -1 } = one.getActor();
    game.world.accounts = { ...game.world.accounts, [account]: { ...one.getAccount(), scrap } };
};
/** Buys whatever is first on their shelf, and returns its id. */
const buyFirst = async (one: One) => {
    const [first] = one.getAccount().shelves[shop] ?? [];
    if (!first) throw new Error('Nothing on the shelf');
    await one.act({ type: 'buy', item: first.item.id, shop, to: 'bag' });
    return first.item.id;
};

it('gives no full refund for something that a friend took through a rift', async () => {
    const game = start();
    const [wren, friend] = [play(game, 'me'), play(game, 'friend')];
    pay(game, wren, 30);
    const id = await buyFirst(wren);
    expect(wren.getAccount().scrap).toBe(0);
    await wren.act({ type: 'take', item: id });
    await wren.act({ type: 'drop', towards: { x: 20, y: 0 } });
    await friend.act({ type: 'pickUp', drop: id });
    expect(friend.getBag()).toContain('cap');
    // The friend walks through the portal with it, and comes back.
    const { createSimulation } = await import('../../src/sim/simulation.ts');
    const { interventions } = createSimulation(content, game.world, strictHost);
    interventions.openRift(friend.getActor(), 1);
    expect(interventions.isInRift(friend.getActor())).toBe(true);
    await game.tick();
    interventions.sendHome(friend.getActor());
    await friend.act({ type: 'take', item: id });
    await friend.act({ type: 'drop', towards: { x: 20, y: 0 } });
    await wren.act({ type: 'pickUp', drop: id });
    await wren.act({ type: 'sell', item: id, shop });
    expect(wren.getBag()).toEqual([]);
    // What it is worth, as it has left town since it was bought.
    expect(wren.getAccount().scrap).toBe(10);
});

it('keeps the shelves, and what was sold, when another character is deleted', async () => {
    const setup = start();
    const main = play(setup, 'me');
    main.leave();
    setup.save();
    // Another day, they first play an alt, which sells something, and is deleted then.
    const game = start();
    const alt = play(game, 'me');
    const cap = alt.give('cap', { level: 1 });
    await alt.act({ type: 'sell', item: cap, shop });
    const before = alt.getAccount().shelves[shop]?.map(({ item }) => item.id);
    expect(before).toContain(cap);
    alt.leave();
    let receive: (data: string) => void = () => {};
    let close = () => {};
    const told: ServerMessage[] = [];
    const connection: Connection = {
        send: (data) =>
            void (typeof data === 'string' && told.push(JSON.parse(data) as ServerMessage)),
        close: () => close(),
        onMessage: (handler) => (receive = handler),
        onClose: (handler) => (close = handler),
    };
    game.join(connection, 'me');
    receive(JSON.stringify({ type: 'delete', id: alt.character }));
    close();
    const back = play(game, 'me', main.character);
    expect(back.getAccount().scrap).toBe(10);
    expect(back.getAccount().shelves[shop]?.map(({ item }) => item.id)).toEqual(before);
});

it('never gives a weapon for a bet on clothes worn in the same place', () => {
    const weapon = {
        kind: 'knife',
        fights: 'melee',
        power: 'attack',
        damage: { min: 1, max: 2 },
    } as const;
    const armed: Content = {
        ...content,
        items: {
            shield: { ...piece, name: 'Shield', wornOn: 'hand' },
            knife: { ...piece, name: 'Knife', wornOn: 'hand', weapon },
        },
    };
    const bets = {
        rarities: { common: 1, magic: 0, rare: 0, legendary: 0 },
        unique: 0,
        markup: 5,
        names: {},
    };
    const rng = createRng(1);
    const won = Array.from(
        { length: 50 },
        () => rollBet(armed, rng, bets, { kind: 'shield' }).kind,
    );
    expect(new Set(won)).toEqual(new Set(['shield']));
});
