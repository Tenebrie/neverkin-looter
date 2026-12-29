import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import { createHitMoments } from '../../src/client/view/hitMoments.ts';
import { createViewBuilder } from '../../src/client/view/viewBuilder.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content, SkillDef } from '../../src/sim/content.ts';
import type { ActorInput } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const body = { radius: 0.5, moveSpeed: 5, acceleration: 1000 };
const createSweep = (damage: number, pushes = 0): SkillDef => ({
    ...{ windup: 0.1, recovery: 0.4, moveFactor: 1, area: { range: 4, arc: 3 } },
    ...{ attack: 'heavy', vfx: { cast: 'slash' } },
    execute(ctx) {
        for (const target of ctx.targets()) {
            void ctx.damage(target, damage);
            if (pushes > 0) ctx.push(target, { x: 0, y: pushes }, 0.2);
        }
    },
});
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: {
            ...body,
            team: 'players',
            maxHealth: 100,
            skills: ['cut', 'shove', 'kill'],
            respawnTime: 1,
        },
        rat: { ...body, team: 'monsters', maxHealth: 100, skills: [] },
    },
    skills: { cut: createSweep(40), shove: createSweep(10, 2), kill: createSweep(1000) },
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

/** A hero sweeps at two rats, one where the blade begins and one where it ends. Returns the frames since the sweep is seen. */
async function sweep(lag: number, slot: 0 | 1 | 2, isWatching: boolean) {
    const game = createGame(content, 'hero', () => 1, strictHost);
    game.world.handling = { knock: { heavy: 0.7 } };
    const join = () => {
        const [near, far] = createPair();
        const session = createSession(addLag(near, lag), content);
        game.join(far);
        return session;
    };
    const [hitter, friend] = [join(), join()];
    const eyes = isWatching ? friend : hitter;
    const moments = createHitMoments(content);
    const builder = createViewBuilder(content);
    const rats: { id: number; x: number; y: number }[] = [];
    const frames: {
        hits: number[];
        deaths: number[];
        rats: ({ health: number; moved: number } | undefined)[];
        /** How far from its place each is drawn, also once it has died. */
        drawn: (number | undefined)[];
    }[] = [];
    let hasBegun = false;
    for (let tick = 0; tick < 240; tick++) {
        const hero = game.world.actors.find(({ id }) => id === hitter.playerId);
        if (tick === 120 && hero)
            for (const side of [-1, 1]) {
                const { x, y } = hero.position;
                const spot = { x: x + 1.2, y: y + side * 2.2 };
                rats.push({ ...spot, id: spawnActor(game.world, content, 'rat', spot).id });
            }
        for (const session of [hitter, friend]) {
            const input: ActorInput = {
                ...{ move: { x: 0, y: 0 }, aim: { x: 1000, y: hero?.position.y ?? 0 } },
                ...(session === hitter && tick === 170 && { skill: slot }),
            };
            if (!session.paused) session.tick(input);
            if (session === eyes) continue;
            session.frame(session.paused ? 0 : 1 / 60, 1);
        }
        const raw = eyes.frame(eyes.paused ? 0 : 1 / 60, 1);
        const self = eyes.playerId ?? 0;
        const frame = moments.follow(raw, self, () => ({ way: 1, points: undefined }));
        builder.record(frame.events, frame.time, self, frame.arrived);
        const { actors } = builder.view(frame.actors, { x: 0, y: 0 }, frame.time);
        hasBegun ||= frame.events.some(({ type }) => type === 'skill');
        if (hasBegun)
            frames.push({
                hits: frame.events.flatMap((one) => (one.type === 'hit' ? [one.target] : [])),
                deaths: frame.events.flatMap((one) => (one.type === 'death' ? [one.actor] : [])),
                drawn: rats.map(({ id, x, y }) => {
                    const position = actors.find((one) => one.id === id)?.position;
                    return position && Math.hypot(position.x - x, position.y - y);
                }),
                rats: rats.map(({ id, x, y }) => {
                    const actor = frame.actors.find((one) => one.id === id);
                    const view = actors.find((one) => one.id === id);
                    if (!actor || !view) return undefined;
                    const moved = Math.hypot(view.position.x - x, view.position.y - y);
                    return { health: actor.health, moved };
                }),
            });
        await game.tick();
        vi.advanceTimersByTime(tick % 3 === 0 ? 16 : 17);
    }
    const hitAt = rats.map(({ id }) => frames.findIndex(({ hits }) => hits.includes(id)));
    return { frames, hitAt, ids: rats.map(({ id }) => id) };
}

const cases = [0, 100, 200].flatMap((lag) => [
    { lag, isWatching: false },
    { lag, isWatching: true },
]);

it.each(cases)('nothing is seen of a hit before the blade gets there: %o', async (one) => {
    for (const slot of [0, 1] as const) {
        const { frames, hitAt } = await sweep(one.lag, slot, one.isWatching);
        const [first = NaN, second = NaN] = hitAt;
        expect(first).toBeGreaterThanOrEqual(0);
        expect(second).toBeGreaterThan(first + 1);
        expect(second).toBeLessThanOrEqual(9);
        for (const [rat, at] of hitAt.entries())
            for (const { rats } of frames.slice(0, at)) {
                expect(rats[rat]?.health).toBe(100);
                // The rest of them walk no faster than this.
                expect(rats[rat]?.moved).toBeLessThan(slot === 0 ? 0.05 : 0.12 * at);
            }
        // Each is hit once, and all of it has come in the end.
        expect(frames.flatMap(({ hits }) => hits)).toHaveLength(2);
        const last = frames.at(-1)!;
        for (const rat of last.rats) {
            expect(rat?.health).toBe(slot === 0 ? 60 : 90);
            expect(rat?.moved).toBeGreaterThan(slot === 0 ? 0.6 : 1.9);
        }
    }
});

it.each(cases)('whoever dies of it stands until then: %o', async ({ lag, isWatching }) => {
    const { frames, hitAt, ids } = await sweep(lag, 2, isWatching);
    for (const [rat, at] of hitAt.entries()) {
        for (const { rats, deaths } of frames.slice(0, at)) {
            expect(rats[rat]).toBeDefined();
            expect(deaths).not.toContain(ids[rat]);
        }
        expect(frames.flatMap(({ deaths }) => deaths)).toContain(ids[rat]);
    }
    expect(frames.at(-1)?.rats).toEqual([undefined, undefined]);
});

it.each(cases)('whoever dies of it is held, and then thrown once: %o', async (one) => {
    const { frames, hitAt } = await sweep(one.lag, 2, one.isWatching);
    for (const [rat, at] of hitAt.entries()) {
        const drawn = frames.slice(at).map((frame) => frame.drawn[rat]);
        const end = drawn.indexOf(undefined);
        // It is there until it is gone for good, within a second.
        expect(end).toBeGreaterThan(20);
        expect(end).toBeLessThan(60);
        expect(drawn.slice(end).every((away) => away === undefined)).toBe(true);
        const ways = drawn.slice(0, end).map((away) => away ?? 0);
        // The first that the blade meets for as long as a killing blow holds, and the second for a moment.
        const isFirst = at === Math.min(...hitAt);
        for (const away of ways.slice(0, isFirst ? 8 : 3)) expect(away).toBeLessThan(0.02);
        const steps = ways.slice(1).map((now, index) => now - (ways[index] ?? 0));
        expect(Math.min(...steps)).toBeGreaterThan(-0.02);
        expect(ways.at(-1)).toBeGreaterThan(0.8);
    }
});
