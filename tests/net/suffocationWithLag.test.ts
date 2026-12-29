import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { content as game } from '../../src/content/gameContent.ts';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const idler = { radius: 0.5, moveSpeed: 0, acceleration: 50, maxHealth: 1000, skills: [] };
const content: Content = {
    ...game,
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...idler, team: 'players', moveSpeed: 5 },
        idler: { ...idler, team: 'monsters' },
    },
};
const WORN = {
    ...{ head: 'diversHelmet', torso: 'diversSuit' },
    ...{ hands: 'diversGauntlets', waist: 'diversWeightBelt' },
};

function createPair(): [Connection, Connection] {
    const handlers: ((data: Message) => void)[] = [() => {}, () => {}];
    const end = (own: number): Connection => ({
        send: (data) => handlers[1 - own]?.(data),
        close() {},
        onMessage: (handler) => (handlers[own] = handler),
        onClose() {},
    });
    return [end(0), end(1)];
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
});
afterEach(() => {
    vi.useRealTimers();
});

it.each([0, 100, 200])(
    'the wearer and a friend see air run out once and without steps back, with %i ms of lag',
    async (lag) => {
        const server = createGame(content, 'hero', () => 1, strictHost);
        const sessions = [lag, 0].map((delay) => {
            const [near, far] = createPair();
            const session = createSession(addLag(near, delay), content);
            server.join(far);
            return { session, seen: [] as string[], air: [] as number[] };
        });
        let foe = 0;
        for (let tick = 0; tick < 520; tick++) {
            const wearer = server.world.actors.find(({ kind }) => kind === 'hero');
            if (tick === 120 && wearer) {
                wearer.inventory = {
                    bag: [],
                    worn: Object.fromEntries(
                        Object.entries(WORN).map(([slot, kind], id) => [
                            slot,
                            { id: 900 + id, kind },
                        ]),
                    ),
                };
                const { x, y } = wearer.position;
                foe = spawnActor(server.world, content, 'idler', { x: x + 3, y }).id;
            }
            for (const { session, seen, air } of sessions) {
                if (!session.paused) session.tick({ move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } });
                const { actors } = session.frame(session.paused ? 0 : 1 / 60, 1);
                const buffs = actors.find(({ id }) => id === foe)?.buffs;
                if (!buffs) continue;
                const now =
                    'suffocating' in buffs ? 'out' : 'suffocation' in buffs ? 'losing' : 'fine';
                if (seen.at(-1) !== now) seen.push(now);
                if (buffs['suffocation']) air.push(buffs['suffocation'].stacks);
            }
            await server.tick();
            vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
        }
        for (const { seen, air } of sessions) {
            expect(seen.filter((one, index) => index > 0 || one !== 'fine')).toEqual([
                'losing',
                'out',
            ]);
            expect(air).toEqual(air.toSorted((a, b) => a - b));
        }
    },
);
