import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ActorDef, Content, SkillDef } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import type { SlotDef } from '../sim/items.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Actor, ActorInput } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content as game } from './gameContent.ts';

const base = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10_000 };
const quick = {
    ...{ windup: 0, recovery: 0.1, moveFactor: 0 },
    area: { range: 5, arc: Math.PI * 2 },
};
const slot: SlotDef = {
    ...{ name: 'feet', label: 'Feet', takes: 'feet' },
    ...{ at: { x: 0, y: 0 }, size: { width: 2, height: 2 } },
};

const swing: SkillDef = {
    ...quick,
    execute(ctx) {
        for (const target of ctx.targets({ by: 'body', damage: 100 }))
            void ctx.damage(target, 100, { direct: true });
    },
};
/** Flies ahead slowly, and ends at the first it meets. */
const arrow: SkillDef = {
    ...quick,
    outlivesUser: true,
    async execute(ctx) {
        const hits = { by: 'projectile', damage: 100, pierces: false } as const;
        for (let x = 1; x <= 12; x++) {
            const [target] = ctx.opponents({ x, y: 0 }, 0.3, { from: { x: x - 1, y: 0 }, hits });
            if (target) return void ctx.damage(target, 100, { direct: true });
            await ctx.wait(0.05);
        }
    },
};
const roll: SkillDef = { ...quick, dodges: 0.05, execute: () => {} };

function setup(types: ActorDef['types'], more: Partial<ActorDef> = {}) {
    const hero: ActorDef = {
        ...{ ...base, team: 'players', dodge: 'roll' },
        ...{ skills: ['swing', 'arrow'] },
        ...{ body: { slots: [slot], size: { width: 4, height: 4 } }, ...more },
        ...(types && { types }),
    };
    const content: Content = {
        ...game,
        classes: {},
        actors: {
            ...game.actors,
            hero,
            post: { ...base, team: 'monsters', skills: [] },
        },
        skills: { ...game.skills, swing, arrow, roll },
    };
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const events: SimEvent[] = [];
    const add = (kind: string, x: number, y = 0): Actor =>
        spawnActor(world, content, kind, { x, y });
    const user = add('hero', 0);
    const run = async (ticks: number, input: Partial<ActorInput> = {}) => {
        const still = { move: { x: 0, y: 0 }, aim: { x: 9, y: 0 } };
        for (let tick = 0; tick < ticks; tick++) {
            const { skill, ...held } = input;
            const now = { ...still, ...held, ...(tick === 0 && skill !== undefined && { skill }) };
            events.push(...(await simulation.step(new Map([[user.id, now]]))));
        }
    };
    return { content, world, simulation, events, add, user, run };
}

it('an ally who left the game is not healed, nor stops the shot', async () => {
    const { add, run, simulation, events } = setup({ life: 0.5, physical: 0.5 });
    const friend = add('hero', 6);
    friend.health = 5000;
    await run(4, { skill: 1, ally: friend.id });
    simulation.removeActor(friend.id);
    await run(60);
    expect(events.filter(({ type }) => type === 'heal')).toEqual([]);
    expect(friend.health).toBe(5000);
});

it('a practice friend counts as a group, to try alone what asks for one', async () => {
    const { add, run, user } = setup({ physical: 1 });
    add('practiceFriend', 2);
    await run(5);
    expect(user.inGroup).toBe(true);
});

it('heals a tenth of what the same hit deals, also after a dodge', async () => {
    const dealt = async (types: ActorDef['types'], kind: string) => {
        const { add, run, user } = setup(types, { wears: ['softBoots'] });
        const { inventory } = user;
        const boots = inventory?.worn.feet;
        if (!inventory || !boots) throw new Error('No boots');
        const readied = { ...boots, affixes: [{ id: 'ofTheSidestep', value: 25 }] };
        user.inventory = { ...inventory, worn: { feet: readied } };
        const target = add(kind, 2);
        target.health = 5000;
        await run(20, { skill: 'dodge' });
        await run(2, { skill: 0 });
        return Math.abs(target.health - 5000);
    };
    const harm = await dealt({ physical: 1 }, 'post');
    expect(harm).toBeGreaterThan(100);
    // What the status gives back in these ticks is far less than the difference.
    expect(await dealt({ life: 1 }, 'hero')).toBeCloseTo(harm / 10, 0);
});
