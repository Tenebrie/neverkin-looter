import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createSnapshotDecoder } from '../../src/net/snapshot.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import type { ActorInput } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const skill = { moveFactor: 0, area: { range: 4, arc: Math.PI * 2 } };
const body = { radius: 0.5, moveSpeed: 5, acceleration: 60 };
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...body, team: 'players', maxHealth: 100, skills: ['box'], respawnTime: 1 },
        dummy: { ...body, moveSpeed: 0, team: 'monsters', maxHealth: 1e6, skills: [] },
    },
    skills: {
        /** With the times of Hoofboxing. */
        box: {
            ...{ ...skill, windup: 0.22, recovery: 0.36 },
            channel: { every: 1, pay: () => true },
            async execute(ctx) {
                do {
                    for (const target of ctx.targets())
                        void ctx.damage(target, 1, { direct: true });
                    await ctx.waitForNextAttack(0.12);
                } while (ctx.isInUse());
            },
        },
    },
};

function createPair(): [Connection, Connection] {
    const handlers = [0, 1].map((): { message: (data: Message) => void; close: () => void } => ({
        message: () => {},
        close: () => {},
    }));
    const end = (own: number): Connection => ({
        send: (data) => handlers[1 - own]?.message(data),
        close: () => handlers.forEach(({ close }) => close()),
        onMessage: (handler) => Object.assign(handlers[own] ?? {}, { message: handler }),
        onClose: (handler) => Object.assign(handlers[own] ?? {}, { close: handler }),
    });
    return [end(0), end(1)];
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
    // Even lag, so that only prediction can differ.
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

/** Plays with a whole client and server, and counts the hits that were shown and dealt. */
async function play(lag: number, inputs: boolean[], known = content) {
    const game = createGame(content, 'hero', () => 1, strictHost);
    const [near, far] = createPair();
    const session = createSession(addLag(near, lag), known);
    let dealt = 0;
    const decode = createSnapshotDecoder();
    const send = far.send.bind(far);
    game.join({
        ...far,
        send(data) {
            if (typeof data !== 'string')
                for (const { event } of decode(data).events)
                    if (event.type === 'hit' && event.source === session.playerId) dealt++;
            send(data);
        },
    });
    let shown = 0;
    const run = async (held: readonly boolean[]) => {
        for (const [tick, isHeld] of held.entries()) {
            const input: ActorInput = {
                move: { x: 0, y: 0 },
                aim: { x: 1000, y: 0 },
                ...(isHeld && { skill: 0 }),
            };
            if (!session.paused) session.tick(input);
            for (const event of session.frame(session.paused ? 0 : 1 / 60, 1).events)
                if (event.type === 'hit' && event.source === session.playerId) shown++;
            await game.tick();
            vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
        }
    };
    await run(Array(60).fill(false) as boolean[]);
    const hero = game.world.actors.find(({ id }) => id === session.playerId);
    if (!hero) throw new Error('Nobody joined');
    const dummy = spawnActor(game.world, content, 'dummy', {
        x: hero.position.x + 1.5,
        y: hero.position.y,
    });
    dummy.health = 1e6;
    await run(Array(60).fill(false) as boolean[]);
    await run([...inputs, ...(Array(120).fill(false) as boolean[])]);
    return { shown, dealt };
}

const hold = (ticks: number) => Array(ticks).fill(true) as boolean[];
const rest = (ticks: number) => Array(ticks).fill(false) as boolean[];

it.each([0, 100])('shows as many hits as five taps deal, with %i ms of lag', async (lag) => {
    const taps = Array.from({ length: 5 }, () => [...hold(3), ...rest(60)]).flat();
    const { shown, dealt } = await play(lag, taps);
    expect(dealt).toBeGreaterThan(5);
    expect(shown).toBe(dealt);
});

/** The game as a client knows it that foresees these hits wrongly. */
const knowingOnly = (execute: Content['skills'][string]['execute']): Content => ({
    ...content,
    skills: { box: { ...content.skills['box']!, execute } },
});

it.each([0, 100])(
    'shows what it did not foresee, once the server says so, with %i ms',
    async (lag) => {
        const blind = knowingOnly(() => {});
        const { shown, dealt } = await play(lag, [...hold(80), ...rest(60)], blind);
        expect(dealt).toBeGreaterThan(5);
        expect(shown).toBe(dealt);
    },
);

it('shows the rest of what it foresaw only in part', async () => {
    const hasty = knowingOnly((ctx) => {
        for (const target of ctx.targets()) void ctx.damage(target, 1, { direct: true });
    });
    const { shown, dealt } = await play(100, [...hold(80), ...rest(60)], hasty);
    expect(dealt).toBeGreaterThan(5);
    expect(shown).toBe(dealt);
});
