import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { TICK_RATE } from './config.ts';
import type { AttackKind, Content } from './content.ts';
import type { SimEvent } from './events.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, moveSpeed: 4, acceleration: 1000, maxHealth: 100 };
const WINDUP = 1;
/** Hits everyone ahead for as much as its name says, as an attack of this kind. */
const createHit = (damage: number, attack?: AttackKind) => ({
    ...{ windup: 0, recovery: 0, moveFactor: 1, area: { range: 4, arc: 3 } },
    ...(attack && { attack }),
    execute(ctx: { targets(): Actor[]; damage(target: Actor, amount: number): unknown }) {
        for (const target of ctx.targets()) void ctx.damage(target, damage);
    },
});
const smash = {
    ...{ windup: WINDUP, recovery: 1, moveFactor: 0, area: { range: 3, arc: 3 } },
    execute() {},
};
const content = {
    room: { width: 40, height: 40 },
    actors: {
        ogre: { ...body, team: 'monsters', skills: ['smash'] },
        brute: { ...body, team: 'monsters', skills: ['smash'], heavy: true },
        hero: { ...body, team: 'players', skills: ['tap', 'hit', 'chop'] },
        king: { ...body, team: 'monsters', skills: ['smash'], title: 'The King' },
    },
    skills: { smash, tap: createHit(4), hit: createHit(20, 'light'), chop: createHit(20, 'heavy') },
} as unknown as Content;

/** Of its own, so that balance changes don't matter here. */
const RULES = { light: 0.1, heavy: 0.15, from: 0.05, onHeavy: 0.4 };

type Move = 'tap' | 'hit' | 'chop';
const SLOTS = { tap: 0, hit: 1, chop: 2 } as const;

/** Someone winds up a blow, while a hero hits them at these ticks. Returns when it lands, in ticks. */
async function land(kind: string, hits: Partial<Record<number, Move>>, tuned = {}) {
    const world = createWorld();
    world.handling = { setBack: { ...RULES, ...tuned }, knock: { light: 0, heavy: 0 } };
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const foe = spawnActor(world, content, kind, { x: 2, y: 0 });
    foe.health = 100;
    foe.action = { skill: 'smash', elapsed: 0, executed: false, aim: { x: 0, y: 0 } };
    const shown: number[] = [];
    for (let tick = 1; tick < 400; tick++) {
        const move = hits[tick];
        foe.health = 100;
        const input: ActorInput = {
            ...{ move: { x: 0, y: 0 }, aim: { x: 10, y: 0 } },
            ...(move && { skill: SLOTS[move] }),
        };
        await simulation.step(new Map([[hero.id, input]]));
        shown.push(foe.action?.elapsed ?? 0);
        if (foe.action?.executed) return { ticks: tick, shown };
    }
    return { ticks: Infinity, shown };
}
const USUAL = WINDUP * TICK_RATE;

describe('a hit on someone who winds up an attack', () => {
    it('sets it back by a tenth of a second for each tenth of their health', async () => {
        expect((await land('ogre', {})).ticks).toBe(USUAL);
        const { ticks, shown } = await land('ogre', { 30: 'hit' });
        expect(ticks).toBe(USUAL + 12);
        // Their body goes by the same number, so it is seen to go back.
        expect(Math.min(...shown.slice(29))).toBeLessThan(shown[28] ?? 0);
    });

    it('sets it back half as much again if it is a heavy one, and not at all if it is a scratch', async () => {
        expect((await land('ogre', { 30: 'chop' })).ticks).toBe(USUAL + 18);
        expect((await land('ogre', { 30: 'tap' })).ticks).toBe(USUAL);
    });

    it('does less to someone heavy, and nothing to a boss', async () => {
        const heavy = (await land('brute', { 30: 'hit' })).ticks - USUAL;
        expect(heavy).toBeGreaterThan(0);
        expect(heavy).toBeLessThan(12 * 0.6);
        expect((await land('king', { 30: 'chop' })).ticks).toBe(USUAL);
    });

    it('no longer does anything in the last moment before it lands', async () => {
        expect((await land('ogre', { [USUAL - 11]: 'chop' })).ticks).toBe(USUAL);
        expect((await land('ogre', { [USUAL - 15]: 'chop' })).ticks).toBeGreaterThan(USUAL);
    });

    it('never holds it up for longer than its own wind-up in all', async () => {
        const all = Object.fromEntries(Array.from({ length: 390 }, (_, tick) => [tick, 'chop']));
        const { ticks } = await land('ogre', all as Record<number, Move>);
        expect(ticks).toBeGreaterThan(USUAL * 1.5);
        expect(ticks).toBeLessThanOrEqual(USUAL * 2 + 1);
    });

    it('goes by what the world says instead', async () => {
        expect((await land('ogre', { 30: 'hit' }, { light: 0 })).ticks).toBe(USUAL);
        expect((await land('ogre', { 30: 'tap' }, { from: 0, light: 0.5 })).ticks).toBe(USUAL + 12);
    });
});

describe('a hit on someone who only walks', () => {
    /** How far they get in a second while they are hit every so many ticks, or never. */
    const walk = async (every: number | 'never', move: Move = 'hit') => {
        const world = createWorld();
        world.handling = { setBack: RULES };
        const simulation = createSimulation(content, world, strictHost);
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        const foe = spawnActor(world, content, 'ogre', { x: 2, y: 0 });
        for (let tick = 0; tick < 60; tick++) {
            foe.health = 100;
            const walks = { move: { x: 0, y: 1 }, aim: { x: 2, y: 10 } };
            const hits = every !== 'never' && tick % every === 0 && { skill: SLOTS[move] };
            const input = { move: { x: 0, y: 1 }, aim: { x: 10, y: hero.position.y }, ...hits };
            await simulation.step(
                new Map<number, ActorInput>([
                    [hero.id, input],
                    [foe.id, walks],
                ]),
            );
        }
        return foe.position.y;
    };

    it('stops them for a moment, if it is large enough', async () => {
        const free = await walk('never');
        expect(await walk(1000)).toBeLessThan(free - 0.4);
        expect(await walk(1000, 'tap')).toBeCloseTo(free, 1);
    });

    it('never pins them down', async () => {
        const free = await walk('never');
        expect(await walk(1)).toBeGreaterThan(free * 0.4);
    });
});

it('tells with a hit which attack it was, whatever its user does by then', async () => {
    const events: SimEvent[] = [];
    const world = createWorld();
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    spawnActor(world, content, 'ogre', { x: 2, y: 0 });
    for (const move of ['hit', 'chop', 'tap'] as const)
        events.push(
            ...(await simulation.step(
                new Map([
                    [hero.id, { move: { x: 0, y: 0 }, aim: { x: 10, y: 0 }, skill: SLOTS[move] }],
                ]),
            )),
        );
    const told = events.flatMap((event) => (event.type === 'hit' ? [event.attack] : []));
    expect(told).toEqual(['light', 'heavy', undefined]);
});
