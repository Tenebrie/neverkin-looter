import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import { createSimulation } from './simulation.ts';
import type { DamageMix } from './stats.ts';
import { createWorld, spawnActor } from './world.ts';

const base = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10_000 };
const theme = { hot: 0, main: 0, deep: 0 };
const cast = { windup: 0, recovery: 0.1, moveFactor: 0, area: { range: 3, arc: Math.PI * 2 } };
/** Hits everyone near its user after a moment, once the cooldown has long begun. */
const late: SkillDef = {
    ...{ ...cast, cooldown: { seconds: 10, backOnMiss: 0.75 } },
    async execute(ctx) {
        await ctx.wait(0.5);
        const hits = { by: 'body', damage: 1 } as const;
        for (const target of ctx.targets(hits)) void ctx.damage(target, 1);
    },
};
const createContent = (types: DamageMix): Content => {
    const hero: ActorDef = { ...base, team: 'players', types, skills: ['late', 'twice', 'plain'] };
    return {
        room: { width: 40, height: 40 },
        actors: { hero, post: { ...base, team: 'monsters', skills: [] } },
        skills: {
            late,
            twice: { ...late, cooldown: { seconds: 10, charges: 2, backOnMiss: 0.75 } },
            plain: { ...late, cooldown: 10 },
        },
        damageTypes: {
            ...{ physical: { name: 'Physical', theme }, kinetic: { name: 'Kinetic', theme } },
            ...{ fire: { name: 'Fire', theme }, cold: { name: 'Cold', theme } },
            ...{ static: { name: 'Static', theme }, nature: { name: 'Nature', theme } },
            ...{ force: { name: 'Force', theme }, spirit: { name: 'Spirit', theme } },
            life: { name: 'Life', theme, heals: 0.1 },
        },
    };
};

/** Seconds of the cooldown that are left a second after using a skill so often. */
async function measureLeft(
    skill: number,
    near: 'post' | 'hero' | undefined,
    { uses = 1, types = { physical: 1 } }: { uses?: number; types?: DamageMix } = {},
) {
    const content = createContent(types);
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    if (near) spawnActor(world, content, near, { x: 2, y: 0 });
    for (let tick = 0; tick < 60 * uses; tick++) {
        const input = { move: { x: 0, y: 0 }, aim: { x: 2, y: 0 } };
        const asked = tick % 60 === 0 ? { ...input, skill } : input;
        await simulation.step(new Map([[hero.id, asked]]));
    }
    return (hero.cooldowns[['late', 'twice', 'plain'][skill] ?? ''] ?? 0) / 60;
}

it('gives a share of the cooldown back once a skill is over and has hit nobody', async () => {
    expect(await measureLeft(0, undefined)).toBeCloseTo(1.5, 1);
    expect(await measureLeft(0, 'post')).toBeCloseTo(9, 1);
});

it('gives nothing back without being told to', async () => {
    expect(await measureLeft(2, undefined)).toBeCloseTo(9, 1);
});

it('counts allies whom it heals as met', async () => {
    expect(await measureLeft(0, 'hero')).toBeCloseTo(1.5, 1);
    expect(await measureLeft(0, 'hero', { types: { life: 1 } })).toBeCloseTo(9, 1);
});

it('gives it back for each charge', async () => {
    expect(await measureLeft(1, undefined, { uses: 2 })).toBeCloseTo(3, 1);
    expect(await measureLeft(1, 'post', { uses: 2 })).toBeCloseTo(18, 1);
});
