import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content, SkillDef } from '../../src/sim/content.ts';
import type { ActorInput } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const body = { radius: 0.5, moveSpeed: 8, acceleration: 1000, skills: [] };
const WINDUP = 60;
/** Hits whoever stands ahead for this much. */
const createBlow = (windup: number, range: number, damage: number): SkillDef => ({
    ...{ windup, recovery: 0.5, moveFactor: 1, area: { range, arc: 2 } },
    execute(ctx) {
        for (const target of ctx.targets()) void ctx.damage(target, damage);
    },
});
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...body, team: 'players', maxHealth: 100, skills: ['poke'], respawnTime: 1 },
        ogre: { ...body, team: 'monsters', maxHealth: 100, skills: ['smash'] },
    },
    skills: { poke: createBlow(0, 4, 20), smash: createBlow(WINDUP / 60, 2.5, 10) },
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

/**
 * An ogre winds up while the hero may hit it once. The hero may also walk out of it once they see it land in `leaves`
 * ticks. Returns what they saw of the wind-up in every frame, and at which of them it hit, if it did.
 */
async function fight(lag: number, { hits = false, leaves = 0 }) {
    const game = createGame(content, 'hero', () => 1, strictHost);
    const [near, far] = createPair();
    const session = createSession(addLag(near, lag), content);
    game.join(far);
    const seen: number[] = [];
    let struck: number | undefined;
    let isLeaving = false;
    for (let tick = 0; tick < 420; tick++) {
        const hero = game.world.actors.find(({ kind }) => kind === 'hero');
        if (tick === 140 && hero) {
            // Of its own, so that balance changes don't matter here.
            const setBack = { light: 0.1, heavy: 0.15, from: 0.05, onHeavy: 0.4 };
            game.world.handling = { setBack };
            const { x, y } = hero.position;
            const ogre = spawnActor(game.world, content, 'ogre', { x: x + 2, y });
            ogre.facing = Math.PI;
            ogre.action = { skill: 'smash', elapsed: 0, executed: false, aim: { x, y } };
        }
        const input: ActorInput = {
            move: { x: isLeaving ? -1 : 0, y: 0 },
            aim: { x: 1000, y: 0 },
            ...(hits && tick === 165 && { skill: 0 as const }),
        };
        if (!session.paused) session.tick(input);
        const { actors, events } = session.frame(session.paused ? 0 : 1 / 60, 1);
        const action = actors.find(({ kind }) => kind === 'ogre')?.action;
        if (action && !action.executed) {
            seen.push(action.elapsed);
            // Whoever leaves goes by the last moment, when nothing sets it back any more.
            isLeaving ||= leaves > 0 && WINDUP - action.elapsed <= leaves;
        }
        const isUs = (id: number) => id === session.playerId;
        if (events.some((event) => event.type === 'hit' && isUs(event.target)))
            struck ??= seen.length;
        await game.tick();
        vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
    }
    return { seen, struck };
}

it.each([0, 100, 200])('is seen to go back before it lands, with %i ms of lag', async (lag) => {
    const [usual, later] = [await fight(lag, {}), await fight(lag, { hits: true })];
    // By twelve ticks, as the hit took a fifth of its health.
    expect(later.seen.length - usual.seen.length).toBeGreaterThanOrEqual(11);
    expect(later.seen.length - usual.seen.length).toBeLessThanOrEqual(13);
    for (const { seen, struck } of [usual, later]) {
        // What they saw was over just when it hit them.
        expect(seen.at(-1)).toBeGreaterThan(WINDUP - 4);
        expect(Math.abs((struck ?? 0) - seen.length)).toBeLessThanOrEqual(3);
    }
    const steps = later.seen.slice(1).map((now, index) => now - (later.seen[index] ?? 0));
    expect(Math.min(...steps)).toBeLessThan(0);
    // It winds back rather than jump.
    expect(Math.min(...steps)).toBeGreaterThan(-7);
});

it.each([0, 100, 200])(
    'can be left as late as one that wasn’t set back, with %i ms',
    async (lag) => {
        // Just enough to get out of its reach at this speed.
        const leaves = 11;
        for (const hits of [false, true])
            expect((await fight(lag, { hits, leaves })).struck).toBeUndefined();
    },
);
