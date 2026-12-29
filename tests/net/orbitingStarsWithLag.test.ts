import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { content as game } from '../../src/content/gameContent.ts';
import { listOrbitingStars } from '../../src/content/orbitingStars.ts';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import { TICK_RATE } from '../../src/sim/config.ts';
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
    ...{ head: 'stargazersOrrery', torso: 'stargazersMantle' },
    ...{ hands: 'stargazersGloves', waist: 'stargazersAstrolabeBelt' },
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

/** How far from a star that they see somebody may see it burst, in metres. As far as one gets in about a tenth of a second. */
const CLOSE = 0.35;

it.each([0, 100, 200])(
    'the wearer and a friend see each star burst once and where it is, with %i ms of lag',
    async (lag) => {
        const server = createGame(content, 'hero', () => 1, strictHost);
        // It has gone on for a while before anyone joins, and so its clock.
        for (let tick = 0; tick < 333; tick++) await server.tick();
        const sessions = [lag, 0].map((delay) => {
            const [near, far] = createPair();
            const session = createSession(addLag(near, delay), content);
            server.join(far);
            return { session, last: [] as { x: number; y: number }[], misses: [] as number[] };
        });
        let wearer = 0;
        for (let tick = 0; tick < 520; tick++) {
            const hero = server.world.actors.find(({ kind }) => kind === 'hero');
            if (tick === 120 && hero) {
                wearer = hero.id;
                hero.inventory = {
                    bag: [],
                    worn: Object.fromEntries(
                        Object.entries(WORN).map(([slot, kind], id) => [
                            slot,
                            { id: 900 + id, kind },
                        ]),
                    ),
                };
                const { x, y } = hero.position;
                spawnActor(server.world, content, 'idler', { x: x + 2.4, y });
            }
            for (const seen of sessions) {
                const { session } = seen;
                if (!session.paused) session.tick({ move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } });
                const { actors, events, time } = session.frame(session.paused ? 0 : 1 / 60, 1);
                for (const event of events) {
                    if (event.type !== 'explosion') continue;
                    const { x, y } = event.position;
                    seen.misses.push(
                        Math.min(...seen.last.map((star) => Math.hypot(star.x - x, star.y - y))),
                    );
                }
                const shown = actors.find(({ id }) => id === wearer);
                // With those that have just burst, as they are gone in the same frame.
                if (shown)
                    seen.last = listOrbitingStars({ ...shown, buffs: {} }, time / TICK_RATE).map(
                        ({ position }) => position,
                    );
            }
            await server.tick();
            vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
        }
        const [own, friend] = sessions.map(({ misses }) => misses);
        expect(own?.length).toBeGreaterThan(1);
        expect(own?.length).toBe(friend?.length);
        for (const miss of [...(own ?? []), ...(friend ?? [])]) expect(miss).toBeLessThan(CLOSE);
    },
);
