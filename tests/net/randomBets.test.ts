import { expect, it } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import type { Connection } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import { getWornItems } from '../../src/sim/inventory.ts';
import type { ItemAction } from '../../src/sim/inventory.ts';
import type { Item } from '../../src/sim/items.ts';
import { strictHost } from '../support/host.ts';
import { createDice, getSeeds } from '../support/randomRuns.ts';

const p = { icon: '', drop: 1 } as const;
const slot = (name: string, takes: string) => ({
    name,
    label: name,
    takes,
    at: { x: 0, y: 0 },
    size: { width: 2, height: 2 },
});
const weapon = {
    kind: 'knife',
    fights: 'melee',
    power: 'attack',
    damage: { min: 1, max: 2 },
} as const;
const affix = {
    kind: 'prefix',
    rollsOn: { head: 'any', hand: 'any' },
    tiers: [{ level: 1, min: 1, max: 9 }],
} as const;
const shops = ['bets', 'hats'];
const content: Content = {
    room: { width: 40, height: 40, entities: [{ kind: 'keeper', position: { x: 0, y: -3 } }] },
    actors: {},
    classes: {
        mage: {
            name: 'Mage',
            team: 'players',
            skills: [],
            bodies: ['small'],
            look: { color: 1, light: { color: 1, intensity: 1, range: 1 } },
        },
    },
    bodies: {
        small: {
            radius: 0.5,
            moveSpeed: 5,
            acceleration: 50,
            maxHealth: 10,
            height: 2,
            slots: [slot('head', 'head'), slot('left', 'hand'), slot('right', 'hand')],
            size: { width: 6, height: 2 },
            name: 'S',
        },
    },
    items: {
        cap: { ...p, name: 'Cap', shape: ['##'], wornOn: 'head' },
        hood: { ...p, name: 'Hood', shape: ['###', '###', '###'], wornOn: 'head' },
        crown: { ...p, name: 'Crown', shape: ['#'], wornOn: 'head', react: {} },
        pike: { ...p, name: 'Pike', shape: ['####'], wornOn: 'hand', fills: 2, weapon },
        knife: { ...p, name: 'Knife', shape: ['#'], wornOn: 'hand', weapon },
    },
    affixes: { a: { ...affix, name: 'A', family: 'a', stats: (health: number) => ({ health }) } },
    skills: {},
    entities: {
        keeper: {
            reach: 100,
            interact: {
                name: 'K',
                greeting: '',
                offers: [
                    { label: 'l', opens: 'locker' },
                    ...shops.map((shop) => ({ label: shop, opens: 'shop' as const, shop })),
                ],
            },
        },
    },
    trade: {
        worth: { base: 3, affix: { worst: 2, average: 2, best: 2 }, unique: 0 },
        shops: {
            bets: {
                name: 'B',
                bets: {
                    rarities: { common: 1, magic: 1, rare: 0, legendary: 0 },
                    unique: 0.1,
                    markup: 4,
                    names: {},
                },
            },
            hats: {
                name: 'H',
                stock: {
                    sells: () => true,
                    count: 4,
                    rarities: { common: 1, magic: 1, rare: 0, legendary: 0 },
                    markup: 2,
                },
            },
        },
    },
};

it.each(getSeeds(40))(
    'adds up, whatever is bet, bought and sold at random, for seed %i',
    async (seed) => {
        const { roll, isOneIn, pick } = createDice(seed);
        const game = createGame(content, undefined, () => seed, strictHost);
        let now = 0;
        const lag = 1 + roll(8);
        const join = (key: string) => {
            const up: [number, string][] = [];
            const down: [number, string | Uint8Array<ArrayBuffer>][] = [];
            let toServer: (d: string) => void = () => {};
            let toClient: (d: never) => void = () => {};
            const server: Connection = {
                send: (d) => void down.push([now + lag, d]),
                close() {},
                onMessage: (h) => (toServer = h),
                onClose() {},
            };
            const client = {
                send: (d: string) => void up.push([now + lag, d]),
                close() {},
                onMessage: (h: never) => (toClient = h),
                onClose() {},
            } as unknown as Connection;
            const session = createSession(client, content);
            game.join(server, key);
            session.create({
                name: 'Wren',
                class: 'mage',
                body: 'small',
                gender: 'nonbinary',
            } as never);
            return {
                session,
                pump() {
                    while (up[0] && up[0][0] <= now) toServer(up.shift()![1]);
                    while (down[0] && down[0][0] <= now) toClient(down.shift()![1] as never);
                },
            };
        };
        const all = [join('me'), join('me'), join('you')];
        const step = async (acts: boolean) => {
            now++;
            for (const one of all) {
                one.pump();
                const { session } = one;
                const me = session.player;
                if (!me) continue;
                const inv = me.inventory;
                const account = session.world.accounts?.[me.account ?? -1];
                const carried = pick([
                    ...(inv?.bag ?? []).map(({ item }) => item),
                    ...(inv?.held ? [inv.held] : []),
                ]);
                const shop = pick(shops)!;
                const shelved = pick(account?.shelves[shop] ?? []);
                const spot = { x: roll(12), y: roll(6), turns: pick([0, 1, 2, 3] as const)! };
                const byHand = pick([
                    { type: 'put', into: 'bag', spot },
                    { type: 'wear', slot: pick(['head', 'left', 'right'])! },
                ] as const)!;
                const drop = pick(session.world.drops);
                const item = acts
                    ? pick<ItemAction | undefined>([
                          shelved && {
                              type: 'buy',
                              item: shelved.item.id,
                              shop,
                              to: isOneIn(3) ? 'bag' : byHand,
                          },
                          shelved && {
                              type: 'buy',
                              item: shelved.item.id,
                              shop,
                              to: isOneIn(3) ? 'bag' : byHand,
                          },
                          carried && { type: 'sell', item: carried.id, shop },
                          carried && { type: 'take', item: carried.id },
                          carried && isOneIn(2) ? { type: 'move', item: carried.id } : undefined,
                          carried && { type: 'equip', item: carried.id },
                          byHand,
                          { type: 'stow' },
                          { type: 'drop', towards: { x: 20, y: 0 } },
                          drop && { type: 'pickUp', drop: drop.id, toHand: isOneIn(2) },
                      ])
                    : undefined;
                session.tick({ move: { x: 0, y: 0 }, aim: { x: 1, y: 1 }, ...(item && { item }) });
            }
            const before = snapshot();
            await game.tick();
            check(before);
        };
        const snapshot = () => {
            const accounts = Object.values(game.world.accounts ?? {});
            const owned: Item[] = [
                ...game.world.actors.flatMap(({ inventory: i }) =>
                    i
                        ? [
                              ...i.bag.map(({ item }) => item),
                              ...getWornItems(i),
                              ...(i.held ? [i.held] : []),
                          ]
                        : [],
                ),
                ...game.world.drops.map(({ item }) => item),
                ...accounts.flatMap(({ locker }) => locker.map(({ item }) => item)),
            ];
            const shelved = accounts.flatMap(({ shelves }) => Object.values(shelves).flat());
            return {
                scrap: accounts.reduce((s, a) => s + a.scrap, 0),
                owned: new Map(owned.map((i) => [i.id, i])),
                count: owned.length,
                shelved,
            };
        };
        let bets = 0;
        let trades = 0;
        const check = (before: ReturnType<typeof snapshot>) => {
            const after = snapshot();
            expect(after.owned.size).toBe(after.count);
            for (const { item } of after.shelved) expect(after.owned.has(item.id)).toBe(false);
            const on = new Map(before.shelved.map((s) => [s.item.id, s]));
            const onNow = new Map(after.shelved.map((s) => [s.item.id, s]));
            let due = before.scrap;
            for (const id of after.owned.keys())
                if (!before.owned.has(id)) {
                    const from = on.get(id);
                    if (from) {
                        due -= from.price;
                        trades++;
                    } else {
                        due -= 12;
                        bets++;
                    }
                }
            for (const id of before.owned.keys())
                if (!after.owned.has(id)) {
                    const to = onNow.get(id);
                    expect(to, 'an item is nowhere').toBeDefined();
                    due += to?.price ?? 0;
                }
            expect(after.scrap).toBe(due);
            for (const { scrap } of Object.values(game.world.accounts ?? {}))
                expect(scrap).toBeGreaterThanOrEqual(0);
        };
        for (let i = 0; i < 40; i++) await step(false);
        game.world.accounts = Object.fromEntries(
            Object.entries(game.world.accounts ?? {}).map(([id, a]) => [id, { ...a, scrap: 600 }]),
        );
        for (let round = 0; round < 6; round++) {
            for (let i = 0; i < 100; i++) await step(true);
            for (let i = 0; i < 40; i++) await step(false);
            for (const { session } of all) {
                const real = game.world.actors.find(({ id }) => id === session.playerId)!;
                const strip = (value: unknown): unknown => JSON.parse(JSON.stringify(value));
                expect(strip(session.player?.inventory)).toEqual(strip(real.inventory));
                expect(strip(session.world.accounts?.[real.account ?? -1])).toEqual(
                    strip(game.world.accounts?.[real.account ?? -1]),
                );
            }
        }
        expect(bets).toBeGreaterThan(5);
        expect(trades).toBeGreaterThan(5);
    },
);
