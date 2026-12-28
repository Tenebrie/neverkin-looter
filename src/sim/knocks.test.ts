import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { AttackKind, Content, SkillDef } from './content.ts';
import type { SimEvent } from './events.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput, Vec2 } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, moveSpeed: 4, acceleration: 1000, maxHealth: 1e6 };
const RULES = { light: 0.3, heavy: 0.7, onHeavy: 0.5 };
const createHit = (times: number, attack?: AttackKind, pushes?: number): SkillDef => ({
    ...{ windup: 0, recovery: 0, moveFactor: 1, area: { range: 9, arc: 6.3 } },
    ...(attack && { attack }),
    execute(ctx) {
        for (const target of ctx.targets()) {
            for (let hit = 0; hit < times; hit++) void ctx.damage(target, 1);
            if (pushes !== undefined) ctx.push(target, { x: 0, y: pushes }, 0.1);
        }
    },
});
const smash: SkillDef = {
    ...{ windup: 1, recovery: 1, moveFactor: 0, area: { range: 3, arc: 3 }, isWarned: true },
    execute() {},
};
const content = {
    room: { width: 20, height: 20 },
    actors: {
        rat: { ...body, team: 'monsters', skills: ['smash'] },
        ox: { ...body, team: 'monsters', skills: [], heavy: true },
        king: { ...body, team: 'monsters', skills: [], title: 'The King' },
        hero: { ...body, team: 'players', skills: ['light', 'heavy', 'spell', 'many', 'shove'] },
        duelist: { ...body, team: 'monsters', skills: ['light'] },
    },
    skills: {
        smash,
        light: createHit(1, 'light'),
        heavy: createHit(1, 'heavy'),
        spell: createHit(1),
        many: createHit(8, 'light'),
        shove: createHit(1, 'light', 2),
    },
} as unknown as Content;
const SLOTS = { light: 0, heavy: 1, spell: 2, many: 3, shove: 4 } as const;
const STILL: Vec2 = { x: 0, y: 0 };

interface Setting {
    kind?: string;
    at?: Vec2;
    change?: (foe: Actor) => void;
    /** Where they walk meanwhile. */
    walks?: Vec2;
}

/** A hero at 0, 0 hits someone once. Returns where they were after every tick, and what was told. */
async function hit(
    move: keyof typeof SLOTS,
    { kind = 'rat', at = { x: 2, y: 0 }, change, walks = STILL }: Setting = {},
) {
    const world = createWorld();
    world.handling = { knock: RULES, setBack: { light: 0, heavy: 0 } };
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', STILL);
    const foe = spawnActor(world, content, kind, at);
    change?.(foe);
    const way: Vec2[] = [];
    const events: SimEvent[] = [];
    for (let tick = 0; tick < 30; tick++) {
        const input: ActorInput = {
            ...{ move: STILL, aim: { x: 10, y: 0 } },
            ...(tick === 0 && { skill: SLOTS[move] }),
        };
        const own: ActorInput = { move: walks, aim: { x: -10, y: 0 } };
        const inputs = new Map([
            [hero.id, input],
            [foe.id, own],
        ]);
        events.push(...(await simulation.step(inputs)));
        way.push({ ...foe.position });
    }
    const end = way.at(-1) ?? at;
    const told = events.flatMap((event) => (event.type === 'hit' ? [event.knock] : []));
    return { x: end.x - at.x, y: end.y - at.y, way, told, foe, hero };
}

describe('a hit of an attack with a weapon', () => {
    it('knocks someone away from its user, further if it is heavy, and says so', async () => {
        const light = await hit('light');
        expect(light.x).toBeCloseTo(0.3);
        expect(light.told).toEqual([{ x: expect.closeTo(0.3) as number, y: 0 }]);
        expect((await hit('heavy')).x).toBeCloseTo(0.7);
        expect((await hit('light', { at: { x: 0, y: -2 } })).y).toBeCloseTo(-0.3);
    });

    it('eases out, and is over in a moment', async () => {
        const { way } = await hit('heavy');
        const steps = way.slice(1).map(({ x }, index) => x - (way[index]?.x ?? 0));
        const moving = steps.filter((step) => step > 1e-6);
        expect(moving.length).toBeLessThanOrEqual(12);
        expect(moving).toEqual(moving.toSorted((a, b) => b - a));
    });

    it('does nothing to players and bosses, and less to someone heavy', async () => {
        expect((await hit('heavy', { kind: 'king' })).x).toBe(0);
        expect((await hit('heavy', { kind: 'ox' })).x).toBeCloseTo(0.35);
        const world = createWorld();
        const simulation = createSimulation(content, world, strictHost);
        const hero = spawnActor(world, content, 'hero', { x: 2, y: 0 });
        const duelist = spawnActor(world, content, 'duelist', STILL);
        const input = { move: STILL, aim: { x: 10, y: 0 }, skill: 0 as const };
        for (let tick = 0; tick < 20; tick++) await simulation.step(new Map([[duelist.id, input]]));
        expect(hero.position.x).toBe(2);
    });

    it('gets hardly further with many at once', async () => {
        const { x } = await hit('many');
        expect(x).toBeGreaterThan(0.3);
        expect(x).toBeLessThanOrEqual(0.3 * 1.5 + 1e-6);
    });

    it('gives way to the push of a skill, and nothing else knocks', async () => {
        const { x, y } = await hit('shove');
        expect(x).toBeCloseTo(0);
        expect(y).toBeCloseTo(2);
        expect((await hit('spell')).x).toBe(0);
    });

    it('goes through no wall', async () => {
        const { x } = await hit('heavy', { at: { x: 9.3, y: 0 } });
        expect(x).toBeLessThanOrEqual(0.2 + 1e-6);
    });

    it('lets them walk on meanwhile', async () => {
        const free = await hit('spell', { walks: { x: 0, y: 1 } });
        const { x, y } = await hit('heavy', { walks: { x: 0, y: 1 } });
        expect(y).toBeCloseTo(free.y, 1);
        expect(x).toBeGreaterThan(0.6);
    });

    it('goes on with what they wind up, and leaves an area that is about to land where it is', async () => {
        const windUp = (elapsed: number) => (actor: Actor) => {
            actor.action = { skill: 'smash', elapsed, executed: false, aim: STILL };
        };
        const early = await hit('heavy', { change: windUp(5) });
        expect(early.x).toBeCloseTo(0.7);
        expect(early.foe.action?.skill).toBe('smash');
        const late = await hit('heavy', { change: windUp(45) });
        expect(late.x).toBe(0);
        expect(late.told).toEqual([undefined]);
    });
});
