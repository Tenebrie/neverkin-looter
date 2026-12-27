import { expect, it } from 'vitest';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import type { ByHand } from '../../src/sim/inventory.ts';
import { BAG } from '../../src/sim/inventory.ts';
import { strictHost } from '../support/host.ts';
import { play } from '../support/playInGame.ts';

const piece = { icon: '', shape: ['##'], wornOn: 'head', drop: 1 } as const;
const shop = 'hatter';
const weapon = {
    kind: 'knife',
    fights: 'melee',
    power: 'attack',
    damage: { min: 1, max: 2 },
} as const;
const size = { width: 2, height: 2 };
const head = { name: 'head', label: 'Head', takes: 'head', at: { x: 0, y: 0 }, size };
const bets = {
    rarities: { common: 1, magic: 0, rare: 0, legendary: 0 },
    unique: 0,
    markup: 5,
    names: {},
};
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
            ...{ slots: [head], size: { width: 2, height: 2 }, name: 'Small' },
        },
    },
    items: {
        cap: { ...piece, name: 'Cap' },
        hood: { ...piece, name: 'Hood', shape: ['##', '##'] },
        crown: { ...piece, name: 'Crown', shape: ['#'], react: {} },
        knife: { ...piece, name: 'Knife', wornOn: 'hand', shape: ['#'], weapon },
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
        shops: { [shop]: { name: 'Bets', bets } },
    },
};

function start(unique = 0) {
    const table = {
        ...content.trade,
        shops: { [shop]: { name: 'Bets', bets: { ...bets, unique } } },
    };
    const trade = {
        worth: { base: 10, affix: { worst: 2, average: 2, best: 2 }, unique: 0 },
        ...table,
    };
    const game = createGame({ ...content, trade }, undefined, () => 5, strictHost);
    const wren = play(game, 'me');
    wren.getActor().inventory = { worn: {}, bag: [] };
    const pay = (scrap: number) => {
        const { account = -1 } = wren.getActor();
        game.world.accounts = {
            ...game.world.accounts,
            [account]: { ...wren.getAccount(), scrap },
        };
    };
    pay(200);
    const [onHead, onKnife] = ['head', 'hand'].map((slot) => {
        const kinds = { head: 'cap', hand: 'knife' };
        const its = wren
            .getAccount()
            .shelves[shop]?.find(({ item }) => item.kind === kinds[slot as keyof typeof kinds]);
        if (!its) throw new Error(`No bet on ${slot}`);
        return its.item.id;
    }) as [number, number];
    return { game, wren, pay, onHead, onKnife };
}
const bet = (item: number, to: 'bag' | ByHand = 'bag') =>
    ({ type: 'buy', item, shop, to }) as const;

it('takes the price once, gives something of what was bet on, and stays on the shelf', async () => {
    const { wren, onHead, onKnife } = start();
    const { shelves } = wren.getAccount();
    expect(shelves[shop]).toHaveLength(2);
    const seen = new Set<string>();
    await wren.act(bet(onKnife));
    expect(wren.getBag()).toEqual(['knife']);
    for (let time = 0; time < 3; time++) await wren.act(bet(onHead));
    for (const kind of wren.getBag().slice(1)) seen.add(kind);
    expect([...seen].every((kind) => ['cap', 'hood'].includes(kind))).toBe(true);
    expect(wren.getBag()).toHaveLength(4);
    expect(wren.getAccount()).toMatchObject({ scrap: 0, shelves });
    // Not once more without scrap.
    await wren.act(bet(onHead));
    expect(wren.getBag()).toHaveLength(4);
});

it('gives no refunds', async () => {
    const { wren, onKnife } = start();
    await wren.act(bet(onKnife));
    const won = wren.getActor().inventory?.bag[0]?.item;
    if (!won) throw new Error('Nothing won');
    await wren.act({ type: 'sell', item: won.id, shop });
    expect(wren.getAccount().scrap).toBe(160);
});

it('goes where it is put, or on right away, or else wherever there is room', async () => {
    const { wren, onHead, onKnife } = start();
    await wren.act(bet(onKnife, { type: 'put', into: 'bag', spot: { x: 7, y: 4, turns: 0 } }));
    expect(wren.getActor().inventory?.bag).toMatchObject([{ x: 7, y: 4 }]);
    await wren.act(bet(onHead, { type: 'wear', slot: 'head' }));
    expect(['cap', 'hood']).toContain(wren.getActor().inventory?.worn.head?.kind);
    // Where a cap would fit but a hood doesn't.
    for (let time = 0; time < 2; time++)
        await wren.act(bet(onHead, { type: 'put', into: 'bag', spot: { x: 0, y: 5, turns: 0 } }));
    expect(wren.getAccount().scrap).toBe(0);
    const { bag = [], held } = wren.getActor().inventory ?? {};
    expect(bag.length + (held ? 1 : 0)).toBe(3);
});

it('takes nothing with a full bag', async () => {
    const { game, wren, onHead } = start();
    const bag = Array.from({ length: BAG.width * BAG.height }, (_, index) => ({
        item: { id: game.world.nextId++, kind: 'knife' },
        ...{ x: index % BAG.width, y: Math.floor(index / BAG.width), turns: 0 as const },
    }));
    wren.getActor().inventory = { worn: {}, bag };
    await wren.act(bet(onHead));
    expect(wren.getAccount().scrap).toBe(200);
    // With room for a cap alone, a hood lands on the ground, for whoever paid.
    wren.getActor().inventory = { worn: {}, bag: bag.slice(2) };
    await wren.act(bet(onHead));
    expect(wren.getAccount().scrap).toBe(150);
    const isInBag = wren.getBag().includes('cap');
    const dropped = game.world.drops.map(({ item, owner }) => [item.kind, owner]);
    expect(dropped).toEqual(isInBag ? [] : [['hood', wren.getActor().id]]);
});

it('discovers a unique, also where there is none of what was bet on', async () => {
    const { game, wren, onHead, onKnife } = start(1);
    await wren.act(bet(onKnife));
    expect(wren.getBag()).toEqual(['crown']);
    expect(game.world.discovered).toEqual(['crown']);
    await wren.act(bet(onHead));
    expect(wren.getBag()).toEqual(['crown', 'crown']);
});
