import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { strictHost } from '../support/host.ts';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import type { ActorInput, Vec2 } from '../../src/sim/world.ts';

/** With the times and distances of Leap and the body that has it. */
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 60, maxHealth: 100 },
            ...{ skills: [], dodge: 'leap', respawnTime: 1 },
        },
    },
    skills: {
        leap: {
            ...{ windup: 0, recovery: 0.5, cooldown: 2.4, moveFactor: 1, interrupts: true },
            ...{ area: { range: 1, arc: 1 }, aimBy: 'movement', evades: 0.24 },
            carries: { by: 'leap', distance: 6.6 },
            execute() {},
        },
    },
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
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

/** Leaps once with this lag. Returns how far the server moved the player from where their client had them, in all. */
async function leap(lag: number, moveAfter: Vec2): Promise<number> {
    const game = createGame(content, 'hero', () => 1, strictHost);
    const [near, far] = createPair();
    const session = createSession(addLag(near, lag), content);
    game.join(far);
    let corrected = 0;
    for (let tick = 0; tick < 240; tick++) {
        const input: ActorInput = {
            move: tick === 100 ? { x: 1, y: 0 } : tick > 100 ? moveAfter : { x: 0, y: 0 },
            aim: { x: 1000, y: 0 },
            ...(tick === 100 && { skill: 'dodge' }),
        };
        if (!session.paused) session.tick(input);
        session.frame(session.paused ? 0 : 1 / 60, 1);
        const before = session.player && { ...session.player.position };
        await game.tick();
        vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
        const after = session.player?.position;
        if (before && after && tick > 90)
            corrected += Math.hypot(after.x - before.x, after.y - before.y);
    }
    return corrected;
}

const cases = [0, 100, 200].flatMap((lag) => [
    { lag, how: 'standing still', move: { x: 0, y: 0 } },
    { lag, how: 'running on', move: { x: 1, y: 0 } },
]);
it.each(cases)('foresees where it runs out a leap with $lag ms, $how', async ({ lag, move }) => {
    expect(await leap(lag, move)).toBeLessThan(0.01);
});
