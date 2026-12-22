import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getMaxHealth, getStamina, getTitle } from './actorStats.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import type { SimEvent } from './events.ts';
import { createRng } from './rng.ts';
import { createSimulation } from './simulation.ts';
import { getUnitShare, rollUnitSize } from './units.ts';
import type { Actor } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body: ActorDef = {
    team: 'monsters',
    radius: 0.5,
    moveSpeed: 4,
    acceleration: 100,
    maxHealth: 10,
    skills: [],
};
const cast: Omit<SkillDef, 'execute'> = {
    windup: 0,
    recovery: 0,
    moveFactor: 0,
    area: { range: 20, arc: Math.PI * 2 },
    outlivesUser: true,
};

const content: Content = {
    room: { width: 60, height: 60 },
    actors: { hero: { ...body, team: 'players', maxHealth: 1000 }, mite: body },
    buffs: {
        named: {
            titled: true,
            healthFactor: 2,
            shared: { bulk: 120, poise: 24 },
            castsOnDeath: 'burst',
        },
        bulk: { maxStacks: 120, healthAdded: 1 },
        poise: { maxStacks: 24, stamina: { amount: 1, regainedPerSecond: 0, broken: 'bulk' } },
        fatal: { wear: 100 },
        stormy: { casts: { skill: 'zap', every: 0.5 } },
    },
    skills: {
        burst: {
            ...cast,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 120);
            },
        },
        zap: { ...cast, execute() {} },
    },
};

/** A unit of so many, with these buffs, whose first member has the name. */
function setup(size: number, buffs: Record<string, number>) {
    const world = createWorld();
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const members = Array.from({ length: size }, (_, index) =>
        spawnActor(
            world,
            content,
            'mite',
            { x: 5, y: index * 2 - size },
            { buffs, unit: { id: 50, size }, ...(index === 0 && { label: 'Old Snag' }) },
        ),
    );
    const run = async (ticks: number) => {
        const events: SimEvent[] = [];
        for (let tick = 0; tick < ticks; tick++) events.push(...(await simulation.step(new Map())));
        return events;
    };
    /** Something lasting takes the last of their health. */
    const kill = async (actor: Actor) => {
        actor.health = 0.001;
        actor.buffs = { ...actor.buffs, fatal: { stacks: 1, ticksLeft: 100, source: hero.id } };
        await run(16);
        expect(world.actors).not.toContain(actor);
    };
    return { world, hero, members, run, kill };
}

it('rolls how many make a unit, as many as the kind says', () => {
    const rng = createRng(2);
    expect(rollUnitSize(rng, {})).toBe(1);
    expect(rollUnitSize(rng, { unitSize: 3 })).toBe(3);
    const sizes = Array.from({ length: 200 }, () => rollUnitSize(rng, { unitSize: [8, 12] }));
    expect([...new Set(sizes)].sort((a, b) => a - b)).toEqual([8, 9, 10, 11, 12]);
    expect(getUnitShare({})).toBe(1);
    expect(getUnitShare({ unit: { id: 1, size: 4 } })).toBe(0.25);
});

describe('a unit that is special', () => {
    it('shares the flat health and stamina that this adds', () => {
        for (const size of [1, 12]) {
            const { members } = setup(size, { named: 1 });
            const total = members.reduce((sum, one) => sum + getMaxHealth(content, one), 0);
            expect(total).toBeCloseTo((10 * size + 120) * 2);
            const stamina = members.map((one) => getStamina(content, one)?.amount ?? 0);
            expect(stamina.reduce((sum, amount) => sum + amount, 0)).toBe(24);
        }
    });

    it('has one name, which passes on when its leader dies', async () => {
        const { members, kill } = setup(3, { named: 1 });
        const titles = () => members.map((one) => getTitle(content, one));
        const [first, second, third] = members as [Actor, Actor, Actor];
        expect(titles()).toEqual(['Old Snag', undefined, undefined]);
        await kill(second);
        expect(third.label).toBeUndefined();
        await kill(first);
        expect(third.label).toBe('Old Snag');
    });

    it('deals as much in all with what its members do as they die', async () => {
        for (const size of [1, 6]) {
            const { hero, members, kill } = setup(size, { named: 1 });
            for (const one of members) await kill(one);
            expect(1000 - hero.health).toBeCloseTo(120);
        }
    });

    it('lets only its leader cast what a buff casts regularly', async () => {
        const { members, run, kill } = setup(4, { stormy: 1 });
        const casters = async () => {
            const events = await run(120);
            return events.flatMap((event) =>
                event.type === 'skill' && event.skill === 'zap' ? [event.actor] : [],
            );
        };
        const [first, second] = members as [Actor, Actor];
        expect(await casters()).toEqual(Array.from({ length: 4 }, () => first.id));
        await kill(first);
        expect(new Set(await casters())).toEqual(new Set([second.id]));
    });
});
