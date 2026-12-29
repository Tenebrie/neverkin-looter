import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import type { ActorInput } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const body = { radius: 0.5, moveSpeed: 5, acceleration: 60, maxHealth: 1000 };
/** A cart that rolls 12 units along x in a second, once, and takes along whoever stands there. */
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...body, team: 'players', skills: ['dodge'], respawnTime: 1 },
        cart: { ...body, team: 'monsters', skills: ['roll', 'tipOut'] },
        drummer: { ...body, team: 'monsters', skills: ['drum'] },
    },
    skills: {
        dodge: {
            ...{ windup: 0, recovery: 0.3, moveFactor: 1, area: { range: 1, arc: 1 } },
            carries: { by: 'dash', speed: () => 12, steering: 'none' },
            execute() {},
        },
        /** The same, but it tips them out ahead of it before it has ended. */
        tipOut: {
            ...{ windup: 0.5, recovery: 1, moveFactor: 0, area: { range: 12, width: 2 } },
            carries: { by: 'dash', speed: () => 12, steering: 'none' },
            async execute(ctx) {
                for (let left = 14; left > 0; left--) {
                    ctx.runOver(2, 5, { picksUp: true });
                    await ctx.wait(0.05);
                }
                for (const one of ctx.passengers()) ctx.putDown(one, { x: 1.4, y: 0 });
            },
        },
        /** Hits everyone wherever they are, over and over, which asks each client all the time where its player is. */
        drum: {
            ...{ windup: 0, recovery: 30, moveFactor: 0, area: { range: 50, arc: Math.PI * 2 } },
            async execute(ctx) {
                while (ctx.isInUse()) {
                    for (const target of ctx.targets()) void ctx.damage(target, 1);
                    await ctx.wait(1 / 60);
                }
            },
        },
        roll: {
            ...{ windup: 0.5, recovery: 1, moveFactor: 0, area: { range: 12, width: 2 } },
            carries: { by: 'dash', speed: () => 12, steering: 'none' },
            async execute(ctx) {
                while (ctx.isInUse()) {
                    ctx.runOver(2, 5, { picksUp: true });
                    await ctx.wait(0.05);
                }
            },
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

interface RollWish {
    /** After so many ticks of being carried. */
    dodgesAfter?: number;
    skill?: 'roll' | 'tipOut';
    /** Whether something else hits the player all the while. */
    isDrummed?: boolean;
}

/**
 * Rolls at a player with this lag. Returns where the server has them in the end, how often they were hit, and how far
 * they jumped on their own screen from one frame to the next, at most.
 */
async function rollAt(
    lag: number,
    { dodgesAfter, skill = 'roll', isDrummed = false }: RollWish = {},
) {
    const game = createGame(content, 'hero', () => 1, strictHost);
    const [near, far] = createPair();
    const session = createSession(addLag(near, lag), content);
    game.join(far);
    let hits = 0;
    let furthest = 0;
    let carriedFor = 0;
    let ticks = 0;
    let isShownCarried = false;
    let last: { x: number; y: number } | undefined;
    const tick = async (input: Partial<ActorInput> = {}) => {
        if (!session.paused)
            session.tick({ move: { x: 0, y: 0 }, aim: { x: 0, y: 1000 }, ...input });
        const { events, actors } = session.frame(session.paused ? 0 : 1 / 60, 1);
        for (const event of events)
            if (event.type === 'hit' && event.target === session.playerId) hits++;
        const shown = actors.find(({ id }) => id === session.playerId);
        if (shown && last)
            furthest = Math.max(
                furthest,
                Math.hypot(shown.position.x - last.x, shown.position.y - last.y),
            );
        last = shown && { ...shown.position };
        isShownCarried = shown?.carriedBy !== undefined;
        if (isShownCarried) carriedFor++;
        await game.tick();
        vi.advanceTimersByTime(ticks++ % 3 === 0 ? 16 : 17);
    };
    const hero = () => game.world.actors.find(({ id }) => id === session.playerId);
    for (let count = 0; count < 60; count++) await tick();
    const start = { ...hero()!.position };
    const cart = spawnActor(game.world, content, 'cart', { x: start.x - 3, y: start.y });
    cart.facing = 0;
    for (let count = 0; count < 40; count++) await tick();
    furthest = 0;
    cart.action = {
        ...{ skill, elapsed: 0, executed: false },
        aim: { x: start.x + 9, y: start.y },
    };
    if (isDrummed)
        spawnActor(game.world, content, 'drummer', { x: start.x, y: start.y + 9 }).action = {
            ...{ skill: 'drum', elapsed: 0, executed: false },
            aim: { ...start },
        };
    let hasDodged = false;
    for (let count = 0; count < 180; count++) {
        const dodges: boolean = carriedFor === dodgesAfter && !hasDodged;
        await tick(dodges ? { skill: 0 } : {});
        hasDodged ||= dodges;
    }
    const end = hero()!;
    return {
        moved: { x: end.position.x - start.x, y: end.position.y - start.y },
        shownAt: { x: last!.x - end.position.x, y: last!.y - end.position.y },
        ...{ hits, furthest, isShownCarried, isCarried: end.carriedBy !== undefined },
    };
}

it.each([0, 100, 200])('takes a player along to the end, with %i ms of lag', async (lag) => {
    const { moved, shownAt, hits, furthest, isShownCarried, isCarried } = await rollAt(lag);
    expect(moved.x).toBeGreaterThan(7);
    expect(Math.hypot(shownAt.x, shownAt.y)).toBeLessThan(0.1);
    expect(hits).toBe(1);
    expect([isShownCarried, isCarried]).toEqual([false, false]);
    // A tick of the cart is 0.2. The rest is from where they stood into the basket.
    expect(furthest).toBeLessThan(1.8);
});

it.each([0, 100, 200])('loses a player who dodges, with %i ms of lag', async (lag) => {
    const { moved, shownAt, hits, isCarried } = await rollAt(lag, { dodgesAfter: 6 });
    expect(moved.y).toBeGreaterThan(2.5);
    expect(moved.x).toBeLessThan(6);
    expect(Math.hypot(shownAt.x, shownAt.y)).toBeLessThan(0.1);
    expect(hits).toBe(1);
    expect(isCarried).toBe(false);
});

// Any disagreement fails these, see `strictHost`.
it.each([0, 50, 100, 200])(
    'believes a player about where they were carried, also once they were tipped out, with %i ms of lag',
    async (lag) => {
        const wish = { skill: 'tipOut', isDrummed: true } as const;
        const { moved, shownAt, hits, isCarried } = await rollAt(lag, wish);
        expect(moved.x).toBeGreaterThan(6);
        expect(isCarried).toBe(false);
        expect(hits).toBeGreaterThan(20);
        expect(Math.hypot(shownAt.x, shownAt.y)).toBeLessThan(0.1);
    },
);
