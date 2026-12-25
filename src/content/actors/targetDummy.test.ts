import { describe, expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { getMaxHealth } from '../../sim/actorStats.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { createSimulation } from '../../sim/simulation.ts';
import type { ActorInput, Vec2 } from '../../sim/world.ts';
import { createWorld, populateRoom, spawnActor } from '../../sim/world.ts';
import { targetDummy } from './targetDummy.ts';

const content: Content = {
    room: {
        width: 40,
        height: 40,
        actors: [{ kind: 'targetDummy', position: { x: 2, y: 0 } }],
    },
    actors: {
        targetDummy,
        hero: {
            team: 'players',
            radius: 0.5,
            moveSpeed: 6,
            acceleration: 1000,
            maxHealth: 10,
            skills: ['punch'],
        },
    },
    skills: {
        // Twice per second, so 40 damage per second.
        punch: {
            windup: 0.1,
            recovery: 0.4,
            moveFactor: 1,
            area: { range: 3, arc: Math.PI * 2 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 20);
            },
        },
    },
};

function setup() {
    const world = createWorld(1);
    populateRoom(world, content);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const [dummy] = world.actors;
    if (!dummy) throw new Error('No dummy');
    const run = async (seconds: number, input: Partial<ActorInput>) => {
        const still: Vec2 = { x: 0, y: 0 };
        for (let i = 0; i < Math.round(seconds * TICK_RATE); i++) {
            await simulation.step(
                new Map([[hero.id, { move: still, aim: { x: 2, y: 0 }, ...input }]]),
            );
        }
    };
    return { hero, dummy, run };
}

describe('target dummy', () => {
    it('shows damage per second over the whole fight, and never dies', async () => {
        const { dummy, run } = setup();
        expect(dummy.label).toBeUndefined();
        await run(0.2, { skill: 0 });
        expect(dummy.label).toBe('20 dps');
        await run(20, { skill: 0 });
        const [value, unit] = dummy.label?.split(' ') ?? [];
        expect(unit).toBe('dps');
        expect(Number(value)).toBeGreaterThanOrEqual(40);
        expect(Number(value)).toBeLessThanOrEqual(42);
        expect(dummy.health).toBe(getMaxHealth(content, dummy));
    });

    it('falls for 3 seconds without a hit, then starts over', async () => {
        const { dummy, run } = setup();
        await run(5.2, { skill: 0 });
        const shown = () => Number(dummy.label?.split(' ')[0]);
        const atLastHit = shown();
        await run(1.3, {});
        const later = shown();
        expect(later).toBeLessThan(atLastHit * 0.9);
        await run(1.4, {});
        // About 5 seconds of hits, spread over 8.
        expect(shown()).toBeLessThan(later);
        expect(shown()).toBeGreaterThan(atLastHit * 0.5);
        await run(0.5, {});
        expect(dummy.label).toBeUndefined();
        await run(0.2, { skill: 0 });
        expect(dummy.label).toBe('20 dps');
    });

    it('stays in place, and is in the way', async () => {
        const { hero, dummy, run } = setup();
        await run(2, { move: { x: 1, y: 0 }, skill: 0 });
        expect(dummy.position).toEqual({ x: 2, y: 0 });
        expect(hero.position.x).toBeCloseTo(1);
    });

    it('looks at whoever is close, and at nobody far away', async () => {
        const { hero, dummy, run } = setup();
        await run(2, {});
        expect(Math.abs(dummy.facing)).toBeCloseTo(Math.PI);
        hero.position = { x: 2, y: -4 };
        await run(2, {});
        expect(dummy.facing).toBeCloseTo(-Math.PI / 2);
        hero.position = { x: 15, y: 0 };
        await run(2, {});
        expect(dummy.facing).toBeCloseTo(-Math.PI / 2);
    });
});
