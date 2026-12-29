import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import type { Content } from '../../src/sim/content.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const body = { radius: 0.5, moveSpeed: 5, acceleration: 1000 };
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...body, team: 'players', maxHealth: 100, skills: [] },
        rat: { ...body, team: 'monsters', maxHealth: 100, skills: ['bite'] },
    },
    skills: {
        bite: {
            ...{ windup: 0.3, recovery: 0.2, moveFactor: 1, area: { range: 4, arc: 6 } },
            execute(ctx) {
                for (const target of ctx.targets()) void ctx.damage(target, 10);
            },
        },
    },
    buffs: { sightless: { misses: 1 } },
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

/** A rat bites a hero once. Returns what the hero saw of it. */
async function takeBite(lag: number, isBlind: boolean) {
    const game = createGame(content, 'hero', () => 1, strictHost);
    const [near, far] = createPair();
    const session = createSession(addLag(near, lag), content);
    game.join(far);
    const seen: SimEvent[] = [];
    for (let tick = 0; tick < 260; tick++) {
        const hero = game.world.actors.find(({ kind }) => kind === 'hero');
        if (tick === 120 && hero) {
            const { x, y } = hero.position;
            const rat = spawnActor(game.world, content, 'rat', { x: x + 1.5, y });
            if (isBlind) giveBuff(content, rat, 'sightless', hero.id);
            rat.action = { skill: 'bite', elapsed: 0, executed: false, aim: { x, y } };
        }
        if (!session.paused) session.tick({ move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } });
        const { events } = session.frame(session.paused ? 0 : 1 / 60, 1);
        seen.push(...events.filter(({ type }) => type === 'hit' || type === 'evade'));
        await game.tick();
        vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
    }
    const hero = game.world.actors.find(({ kind }) => kind === 'hero');
    return { seen, health: hero?.health };
}

it.each([0, 100, 200])('a miss shows once and never as a hit, with %i ms of lag', async (lag) => {
    const { seen, health } = await takeBite(lag, true);
    expect(seen).toMatchObject([{ type: 'evade', missed: true }]);
    expect(health).toBe(100);
    const usual = await takeBite(lag, false);
    expect(usual.seen).toMatchObject([{ type: 'hit', amount: 10 }]);
    expect(usual.health).toBe(90);
});
