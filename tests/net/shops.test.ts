import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createGame } from '../../src/server/game.ts';
import { createSaveFile } from '../../src/server/saveFile.ts';
import type { Content } from '../../src/sim/content.ts';
import { strictHost } from '../support/host.ts';
import { play } from '../support/playInGame.ts';

const piece = { icon: '', shape: ['##'], wornOn: 'head', drop: 1 } as const;
const shop = 'hatter';
/** Fixed content, so that the live game can change without these tests. */
const content: Content = {
    room: { width: 40, height: 40, entities: [{ kind: 'hatter', position: { x: 0, y: -3 } }] },
    actors: {},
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
    items: {
        cap: { ...piece, name: 'Cap', wornModel: { name: 'crown', color: 1 } },
        cape: {
            ...{ ...piece, name: 'Cape', wornOn: 'shoulders', drop: 0 },
            wornModel: { name: 'crown', color: 1 },
        },
    },
    skills: {},
    entities: {
        hatter: {
            reach: 6,
            interact: {
                ...{ name: 'Hatter', greeting: 'Yes?' },
                offers: [{ label: 'Hats?', opens: 'shop', shop }],
            },
        },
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
let path: string;
beforeEach(() => {
    folder = mkdtempSync(joinPath(tmpdir(), 'shops-'));
    path = joinPath(folder, 'play.json');
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** A server that goes on from the file, as if after a restart. */
const start = () => {
    const file = createSaveFile(path, { log() {} });
    return createGame(content, undefined, () => 5, strictHost, undefined, undefined, {}, file);
};
const listIds = (one: ReturnType<typeof play>) =>
    one.getAccount().shelves[shop]?.map(({ item }) => item.id) ?? [];

it('pays into one purse for all characters of a player, even in the same tick', async () => {
    const game = start();
    const [wren, second, friend] = [play(game, 'me'), play(game, 'me'), play(game, 'friend')];
    const [cap, other] = [wren.give('cap', { level: 1 }), second.give('cap', { level: 1 })];
    wren.ask({ type: 'sell', item: cap, shop });
    await second.act({ type: 'sell', item: other, shop });
    expect([...wren.getBag(), ...second.getBag()]).toEqual([]);
    expect(wren.getAccount()).toBe(second.getAccount());
    expect(wren.getAccount().scrap).toBe(20);
    expect(listIds(wren)).toEqual(expect.arrayContaining([cap, other]));

    // Both want the same one, and there is only enough for one more. One gets it, and pays once.
    wren.ask({ type: 'buy', item: cap, shop, to: 'bag' });
    await second.act({ type: 'buy', item: cap, shop, to: 'bag' });
    expect([...wren.getBag(), ...second.getBag()]).toEqual(['cap']);
    expect(wren.getAccount().scrap).toBe(10);
    expect(listIds(wren)).toHaveLength(3);

    // The friend has shelves of their own, hears of nothing else, and gets nothing.
    expect(friend.getAccount().scrap).toBe(0);
    expect(friend.getSeen()).toEqual([friend.getAccount()]);
    expect(second.getSeen()).toEqual([second.getAccount()]);
    for (const id of listIds(friend)) expect(listIds(wren)).not.toContain(id);
    friend.getActor().inventory = { worn: {}, bag: [] };
    game.world.accounts = {
        ...game.world.accounts,
        [friend.getActor().account ?? -1]: { ...friend.getAccount(), scrap: 1000 },
    };
    await friend.act({ type: 'buy', item: other, shop, to: 'bag' });
    expect(friend.getBag()).toEqual([]);
    expect(friend.getAccount().scrap).toBe(1000);
});

it('keeps scrap over a restart, and has something else on the shelf', async () => {
    let game = start();
    const wren = play(game, 'me');
    const cap = wren.give('cap', { level: 1 });
    await wren.act({ type: 'sell', item: cap, shop });
    game.save();
    game = start();
    const again = play(game, 'me', wren.character);
    expect(again.getAccount().scrap).toBe(10);
    expect(again.getAccount().shelves[shop]).toHaveLength(2);
    expect(again.getBag()).toEqual([]);
    // Also while they are away.
    game = start();
    play(game, 'friend');
    game.save();
    expect(play(start(), 'me').getAccount().scrap).toBe(10);
});

interface Saved {
    players: Record<string, unknown>[];
    leftOver: unknown[];
}
const readFile = () => JSON.parse(readFileSync(path, 'utf8')) as Saved;

it('goes on from a save from before there was scrap, with everything in it', () => {
    let game = start();
    const wren = play(game, 'me');
    wren.give('cap', { level: 1 });
    game.save();
    const before = readFile();
    // Without any, the file looks as it did then.
    expect(before.players.map((player) => Object.keys(player))).toEqual([['key', 'characters']]);
    game = start();
    const again = play(game, 'me', wren.character);
    expect(again.getBag()).toEqual(['cap']);
    expect(again.getAccount()).toMatchObject({ scrap: 0, locker: [] });
    expect(again.getAccount().shelves[shop]).toHaveLength(2);
    game.save();
    expect(readFile()).toEqual(before);
});

it.each([-5, 1.5, 'lots', null])('keeps scrap that makes no sense aside: %s', (scrap) => {
    play(start(), 'me').leave();
    const save = readFile();
    writeFileSync(
        path,
        JSON.stringify({ ...save, players: save.players.map((one) => ({ ...one, scrap })) }),
    );
    const game = start();
    expect(play(game, 'me').getAccount().scrap).toBe(0);
    game.save();
    expect(readFile().leftOver).toEqual([{ key: 'me', scrap }]);
});

it('leaves shopkeepers in what they wear over a restart, and keeps what this version has no use for', async () => {
    let game = start();
    const wren = play(game, 'me');
    const cap = wren.give('cap', { level: 3 });
    await wren.act({ type: 'sell', item: cap, shop });
    expect(wren.getSeen()).toEqual([wren.getAccount()]);
    game.save();
    interface Saved {
        players: { clothes?: unknown[] }[];
    }
    const read = () => JSON.parse(readFileSync(path, 'utf8')) as Saved;
    const worn = { shop, kind: 'cap', level: 3 };
    expect(read().players[0]?.clothes).toEqual([worn]);

    const odd = [
        { shop: 'gone', kind: 'cap' },
        { shop, kind: 'gone' },
        // Nobody has a place for it, and the other is better.
        { shop, kind: 'cape', level: 9 },
        { shop, kind: 'cap', level: 2 },
        7,
    ];
    const known = { ...worn, looksLike: 'cape' };
    const save = read();
    save.players = save.players.map((player) => ({ ...player, clothes: [known, ...odd] }));
    writeFileSync(path, JSON.stringify(save));
    game = start();
    const again = play(game, 'me');
    await again.act({ type: 'stow' });
    expect(again.getAccount().clothes).toMatchObject({ [shop]: [{ kind: 'cap', level: 3 }] });
    expect(again.getAccount().shelves[shop]?.filter(({ from }) => from === 'player')).toEqual([]);
    // The player hears what is worn, but not what only another version knows about it.
    expect(again.getSeen()[0]?.clothes).toEqual({
        [shop]: [expect.not.objectContaining({ extra: expect.anything() as unknown })],
    });
    expect(again.getSeen()[0]?.clothes).toMatchObject({ [shop]: [{ kind: 'cap', level: 3 }] });
    game.save();
    const saved = read().players[0]?.clothes;
    expect(saved).toHaveLength(1 + odd.length);
    expect(saved).toEqual(expect.arrayContaining([known, ...odd]));
});
