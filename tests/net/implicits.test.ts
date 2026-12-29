import { expect, it } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import type { Item, SlotDef } from '../../src/sim/items.ts';
import { getStats } from '../../src/sim/stats.ts';
import type { ActorInput } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const SLOTS = ['hands', 'head', 'belt'];
const slot = (name: string): SlotDef => ({
    ...{ name, label: name, takes: name, at: { x: 0, y: 0 }, size: { width: 1, height: 1 } },
});
const piece = (wornOn: string) => ({
    ...{ name: wornOn, icon: '', shape: ['#'], wornOn, outfit: 'Smith’s' },
});
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 100 },
            skills: [],
            body: { size: { width: 4, height: 4 }, slots: SLOTS.map(slot) },
        },
    },
    skills: {},
    items: {
        gloves: { ...piece('hands'), implicit: { id: 'fists', value: 20 } },
        helmet: piece('head'),
        belt: piece('belt'),
    },
    implicits: {
        fists: {
            name: 'Fists',
            pieces: 3,
            when: {
                text: '{stat}',
                holds: ({ isUnarmed }) => isUnarmed,
                stats: (value) => ({ attackDamage: value }),
            },
        },
    },
};
const still: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } };

it('means the same to the client as to the server, also right after a piece comes off', async () => {
    const handlers: ((data: Message) => void)[] = [() => {}, () => {}];
    const end = (own: number): Connection => ({
        send: (data) => handlers[1 - own]?.(data),
        close() {},
        onMessage: (handler) => (handlers[own] = handler),
        onClose() {},
    });
    const [near, far] = [end(0), end(1)];
    const game = createGame(content, 'hero', () => 1, strictHost);
    const session = createSession(near, content);
    game.join(far);
    const play = async () => {
        for (let i = 0; i < 6; i++) {
            session.tick(still);
            await game.tick();
        }
    };
    await play();
    const actor = game.world.actors.find(({ id }) => id === session.playerId);
    if (!actor) throw new Error('Nobody joined');
    const make = (kind: string): Item => ({ id: game.world.nextId++, kind, level: 6 });
    const worn = { hands: make('gloves'), head: make('helmet'), belt: make('belt') };
    actor.inventory = { bag: [], worn };
    await play();
    const readBoth = () =>
        [session.player, actor].map((one) => one && getStats(content, one).attackDamage);
    expect(readBoth()).toEqual([20, 20]);
    session.tick({ ...still, item: { type: 'unequip', slot: 'belt' } });
    // The client foresees it.
    expect(readBoth()).toEqual([0, 20]);
    await play();
    expect(readBoth()).toEqual([0, 0]);
});
