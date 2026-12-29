import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import { content as gameContent } from '../../src/content/gameContent.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import type { Content } from '../../src/sim/content.ts';
import type { Actor, ActorInput, Vec2 } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const content: Content = {
    ...gameContent,
    room: { width: 60, height: 60 },
    classes: {
        ...gameContent.classes,
        warden: { ...gameContent.classes.warden, skills: ['sapflow'], opensAt: {} },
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

it.each([0, 100])(
    'strikes an ally who runs past, and shows it once on each of them, with %i ms of lag',
    async (lag) => {
        const game = createGame(content, 'warden', () => 1, strictHost);
        const [near, far] = createPair();
        const session = createSession(addLag(near, lag), content);
        game.join(far);
        const { world } = game;
        /** Where strikes were seen, and in which tick after she asked for it. */
        const seen: { at: Vec2; tick: number }[] = [];
        const runners: Actor[] = [];
        const run = async (count: number, asked?: ActorInput['skill']) => {
            for (let tick = 0; tick < count; tick++) {
                const input: ActorInput = {
                    ...{ move: { x: 0, y: 0 }, aim: { x: 0, y: 0 } },
                    ...(asked !== undefined && tick === 0 && { skill: asked }),
                };
                if (!session.paused) session.tick(input);
                for (const event of session.frame(session.paused ? 0 : 1 / 60, 1).events)
                    if (event.type === 'explosion') seen.push({ at: event.position, tick });
                // As fast as a dash.
                for (const { position } of runners) position.y += 0.3;
                await game.tick();
                vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
            }
        };
        await run(60);
        const warden = world.actors.find(({ id }) => id === session.playerId);
        if (!warden) throw new Error('Nobody joined');
        const { x, y } = warden.position;
        const friend = spawnActor(world, content, 'hexdealer', { x: x + 5, y: y - 4 });
        friend.health = 30;
        runners.push(friend);
        giveBuff(content, warden, 'sap', warden.id, { stacks: 100 });
        await run(10);
        await run(60, 0);

        expect(friend.buffs).toHaveProperty('sapflowing');
        expect(warden.buffs).toHaveProperty('sapflowing');
        expect(seen).toHaveLength(2);
        const [own, theirs] = seen;
        expect(own?.at).toEqual(warden.position);
        // Hers comes as she lets go, without waiting for the server, and theirs once it is certain.
        expect(own?.tick).toBeLessThan(14);
        expect(theirs?.at.x).toBeCloseTo(x + 5, 1);
        expect(theirs?.tick).toBeLessThan(14 + (lag * 2 * 60) / 1000 + 8);
    },
);
