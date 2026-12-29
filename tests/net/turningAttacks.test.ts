import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSession } from '../../src/client/session.ts';
import { createViewBuilder } from '../../src/client/view/viewBuilder.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createGame } from '../../src/server/game.ts';
import { brawl, chase } from '../../src/sim/ai.ts';
import type { Area } from '../../src/sim/area.ts';
import { touches } from '../../src/sim/area.ts';
import type { Disagreement } from '../../src/sim/combat.ts';
import type { Content } from '../../src/sim/content.ts';
import { createRng, getNextFloat } from '../../src/sim/rng.ts';
import type { Vec2 } from '../../src/sim/world.ts';
import { spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const body = { radius: 0.5, moveSpeed: 6, acceleration: 60, maxHealth: 1000 };
/** In radians per second. */
const TURNS = 0.4;
/** Someone whose warning turns after a player for 0.8 of a second. */
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: { ...body, team: 'players', skills: [], respawnTime: 1 },
        brute: { ...body, team: 'monsters', turnSpeed: 6, skills: ['smash'], think: chase },
        heavy: {
            ...{ ...body, team: 'monsters', skills: ['smash'], think: brawl(chase) },
            turnSpeed: { most: 2.9, gathers: 5, brakes: 6, strikesWithin: 0.45 },
        },
    },
    skills: {
        smash: {
            ...{ windup: 1, recovery: 9, moveFactor: 0, area: { range: 9, arc: 0.7 } },
            isWarned: true,
            tracks: { speed: TURNS },
            vfx: { windup: 'area' },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 10);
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
    // The lag is uneven, but the same every time.
    const rng = createRng(1);
    vi.spyOn(Math, 'random').mockImplementation(() => getNextFloat(rng));
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

/** How far one angle is from another, the short way round. */
const getOff = (one: number, other: number) =>
    Math.atan2(Math.sin(one - other), Math.cos(one - other));

/** Attacks a player who walks to the side for so many ticks once they see it begin, as it looks on their screen. */
async function attack(lag: number, walksFor: number, kind = 'brute', facing = 0) {
    const disagreements: Disagreement[] = [];
    const game = createGame(content, 'hero', () => 1, {
        ...strictHost,
        onDisagreement: (disagreement) => disagreements.push(disagreement),
    });
    const [near, far] = createPair();
    const session = createSession(addLag(near, lag), content);
    game.join(far);
    const builder = createViewBuilder(content);
    /** The whole of the warning in each frame that has one, and where the player is drawn then. */
    const warnings: { area: Area; at: Vec2 }[] = [];
    let hits = 0;
    let frames = 0;
    const frame = async () => {
        const walks = warnings.length > 0 && warnings.length <= walksFor;
        if (!session.paused)
            session.tick({ move: { x: 0, y: walks ? 1 : 0 }, aim: { x: 0, y: 0 } });
        const { events, actors, time } = session.frame(session.paused ? 0 : 1 / 60, 1);
        const own = actors.find(({ id }) => id === session.playerId);
        for (const event of events)
            if (event.type === 'hit' && event.target === session.playerId) hits++;
        builder.record(events, time);
        const [area] = builder.view(actors, { x: 0, y: 0 }, time).areas;
        if (area && own) {
            const { position, facing, radius, arc = 0 } = area;
            warnings.push({
                area: { position, facing, range: radius, arc },
                at: { ...own.position },
            });
        }
        await game.tick();
        vi.advanceTimersByTime(frames++ % 3 === 0 ? 16 : 17);
    };
    for (let count = 0; count < 60; count++) await frame();
    const hero = game.world.actors.find(({ id }) => id === session.playerId)!;
    const { x, y } = hero.position;
    const brute = spawnActor(game.world, content, kind, { x: x - 5, y });
    brute.facing = facing;
    for (let count = 0; count < 200; count++) await frame();
    const taken = 1000 - hero.health;
    return { warnings, hits, taken, disagreements, facing: brute.facing };
}

it.each([0, 100, 200])('shows where it lands, with %i ms of lag', async (lag) => {
    const outcomes = new Set<number>();
    for (const walksFor of [0, 10, 20, 30, 45, 60]) {
        const { warnings, hits, taken, disagreements, facing } = await attack(lag, walksFor);
        const facings = warnings.map(({ area }) => area.facing);
        // Smoothly: never back, and never by more than a frame's worth and a half.
        const turns = facings.slice(1).map((one, index) => one - (facings[index] ?? one));
        expect(Math.min(...turns)).toBeGreaterThan(-0.002);
        expect(Math.max(...turns)).toBeLessThan((TURNS / 60) * 1.6);
        // It is where it lands a while before it does.
        for (const shown of facings.slice(-9)) expect(shown).toBeCloseTo(facing, 2);
        const { area, at } = warnings.at(-1)!;
        expect(taken, `walking for ${walksFor} ticks`).toBe(touches(area, at, 0.5) ? 10 : 0);
        expect(hits).toBe(taken / 10);
        expect(disagreements).toEqual([]);
        outcomes.add(hits);
    }
    expect([...outcomes].sort()).toEqual([0, 1]);
});

it.each([0, 100, 200])(
    'shows where a heavy one lands that is still turning as it begins, with %i ms of lag',
    async (lag) => {
        const outcomes = new Set<number>();
        for (const walksFor of [0, 20, 60]) {
            const { warnings, hits, taken, disagreements, facing } = await attack(
                lag,
                walksFor,
                'heavy',
                -2.5,
            );
            const facings = warnings.map(({ area }) => area.facing);
            // Its weight takes it on for a moment, without a jump, and then it is where it lands.
            const turns = facings
                .slice(1)
                .map((one, index) => Math.abs(getOff(one, facings[index] ?? one)));
            expect(Math.max(...turns)).toBeLessThan((2.9 / 60) * 1.6);
            expect(Math.abs(getOff(facings[0] ?? 0, facing))).toBeGreaterThan(0.2);
            for (const shown of facings.slice(-9)) expect(getOff(shown, facing)).toBeCloseTo(0, 2);
            const { area, at } = warnings.at(-1)!;
            expect(taken, `walking for ${walksFor} ticks`).toBe(touches(area, at, 0.5) ? 10 : 0);
            expect(hits).toBe(taken / 10);
            expect(disagreements).toEqual([]);
            outcomes.add(hits);
        }
        expect([...outcomes].sort()).toEqual([0, 1]);
    },
);
