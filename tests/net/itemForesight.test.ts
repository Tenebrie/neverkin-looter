import { expect, it } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import type { Content } from '../../src/sim/content.ts';
import type { ActorInput } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 100 },
            ...{ skills: [], wears: ['hat'] },
            body: {
                size: { width: 4, height: 4 },
                slots: [
                    {
                        ...{ name: 'head', label: 'Head', takes: 'head' },
                        ...{ at: { x: 0, y: 0 }, size: { width: 1, height: 1 } },
                    },
                ],
            },
        },
    },
    skills: {},
    buffs: { cosy: {}, wet: {} },
    items: {
        hat: {
            ...{ name: 'Hat', icon: '', shape: ['#'], wornOn: 'head' },
            ...{ stats: { health: 50 }, ownBuffs: ['cosy'] },
        },
    },
};
const still: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } };

it('foresees all that goes with an item, before the server has answered', async () => {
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
    for (const name of ['cosy', 'wet']) giveBuff(content, actor, name, actor.id);
    await play();
    const seen = () => ({
        health: session.player?.health,
        buffs: Object.keys(session.player?.buffs ?? {}),
    });
    expect(seen()).toEqual({ health: 150, buffs: ['cosy', 'wet'] });
    session.tick({ ...still, item: { type: 'unequip', slot: 'head' } });
    const foreseen = seen();
    expect(foreseen).toEqual({ health: 100, buffs: ['wet'] });
    await play();
    expect(seen()).toEqual(foreseen);
});
