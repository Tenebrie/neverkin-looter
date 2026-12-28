import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { NO_STEPS } from '../../../tests/support/noSteps.ts';
import { SKILLED_LEVEL } from '../../../tests/support/skilledLevel.ts';
import type { ActorDef, Content, ItemDef } from '../../sim/api.ts';
import { giveBuff } from '../../sim/buffs.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import { getExperienceAt } from '../../sim/levels.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content as game } from '../gameContent.ts';
import type { WeaponKind } from '../weaponKinds.ts';
import { guardiansFury } from './guardiansFury.ts';

/** Stands still and takes everything, but can be pushed. */
const post: ActorDef = {
    ...{ radius: 0.45, moveSpeed: 0, acceleration: 1, maxHealth: 1e9 },
    ...{ team: 'monsters', skills: [] },
};
const make = (kind: WeaponKind): ItemDef => {
    const found = Object.values(game.items ?? {}).find(({ weapon }) => weapon?.kind === kind)!;
    return { ...found, weapon: { ...found.weapon!, damage: { min: 10, max: 10 }, speed: 1 } };
};
const KINDS = ['sword', 'spear', 'maul', 'handgun', 'rapier'] as const;
const values = { damage: 1, growth: 50 };
const { warden } = game.classes;
// Numbers of its own, so that balance changes don't matter here.
const content: Content = {
    ...game,
    actors: { ...game.actors, post },
    items: { ...game.items, ...Object.fromEntries(KINDS.map((kind) => [kind, make(kind)])) },
    classes: {
        ...game.classes,
        warden: { ...warden, skills: ['guardiansFury'], stats: { spellPower: 0 } },
    },
    skills: {
        ...game.skills,
        ...Object.fromEntries(
            Object.entries(guardiansFury).map(([name, skill]) => [
                name,
                { ...skill, values, adds: {}, knockback: 0.5 },
            ]),
        ),
    },
};

/** Holds the skill for so long. */
async function hold(held: readonly WeaponKind[], at: { x: number; y: number }, seconds: number) {
    const world = createWorld(1);
    world.handling = { ...NO_STEPS, knock: { light: 0, heavy: 0.8 } };
    const simulation = createSimulation(content, world, strictHost);
    const briar = spawnActor(world, content, 'warden', { x: 0, y: 0 }, { body: 'human' });
    briar.experience = getExperienceAt(game.levels, SKILLED_LEVEL);
    const [mainHand, offHand] = held.map((kind, index) => ({ id: 900 + index, kind }));
    briar.inventory = {
        bag: [],
        worn: { ...(mainHand && { mainHand }), ...(offHand && { offHand }) },
    };
    giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
    const target = spawnActor(world, content, 'post', at);
    const events: SimEvent[] = [];
    const input = { move: { x: 0, y: 0 }, aim: { x: 3, y: 0 } };
    for (let tick = 0; tick < seconds * 60; tick++)
        events.push(...(await simulation.step(new Map([[briar.id, { ...input, skill: 0 }]]))));
    const list = <Type extends SimEvent['type']>(type: Type) =>
        events.filter((event): event is EventOf<Type> => event.type === type);
    return { briar, target, list, sap: briar.buffs.sap?.stacks ?? 0 };
}

it('goes on with ever larger heavy attacks, until the sap runs out', async () => {
    const { list, sap } = await hold(['sword'], { x: 2, y: 0 }, 12);
    const uses = list('skill');
    expect(uses.length).toBeGreaterThan(10);
    expect(new Set(uses.map(({ skill }) => skill))).toEqual(new Set(['guardiansFurySword']));
    expect(list('hit').every(({ attack }) => attack === 'heavy')).toBe(true);
    const reaches = uses.slice(0, 10).map(({ reach = 1 }) => reach);
    for (const [index, reach] of reaches.slice(1).entries())
        expect(reach).toBeGreaterThan(reaches[index]!);
    expect(sap).toBeLessThan(20);
});

it.each(['handgun', 'maul'] as const)('makes what bursts larger with a %s', async (kind) => {
    const { list } = await hold([kind], { x: 2, y: 0 }, 3);
    const [first = 0, ...others] = list('explosion').map(({ radius }) => radius);
    // Half as much ground again for each one before.
    expect(others.length).toBeGreaterThan(2);
    for (const [index, radius] of others.entries())
        expect((radius / first) ** 2).toBeCloseTo(1 + ((index + 1) * values.growth) / 100);
});

it('strikes with both weapons at once', async () => {
    const [one, two] = [
        await hold(['sword'], { x: 2, y: 0 }, 0.4),
        await hold(['sword', 'sword'], { x: 2, y: 0 }, 0.4),
    ];
    expect(one.list('hit')).toHaveLength(1);
    expect(two.list('hit')).toHaveLength(2);
});

it('pushes less, whether that comes from the weapon or from any hit', async () => {
    const sword = await hold(['sword'], { x: 2, y: 0 }, 0.45);
    const { knock } = sword.list('hit')[0]!;
    expect(knock?.x).toBeCloseTo(0.4);
    // Its sweep pushes 2 m, and that goes before the hit.
    const spear = await hold(['spear'], { x: 2, y: 0 }, 0.5);
    expect(spear.target.position.x).toBeCloseTo(3, 1);
});

// The user loves it: nobody may "fix" that the other weapon strikes while the rapier takes her along.
it.each([
    ['rapier', 'sword'],
    ['sword', 'rapier'],
    ['rapier', 'maul'],
    ['handgun', 'rapier'],
    ['rapier', 'rapier'],
] as const)('dashes with a %s and a %s, and strikes with both', async (main, off) => {
    const { briar, list } = await hold([main, off], { x: 2, y: 0 }, 0.45);
    expect(briar.position.x).toBeGreaterThan(3.5);
    expect(list('skill').map(({ skill }) => skill.toLowerCase())).toEqual([
        `guardiansfury${main}`,
        `guardiansfury${off}`,
    ]);
});

it('stays where it is without a rapier', async () => {
    const { briar } = await hold(['sword', 'maul'], { x: 2, y: 0 }, 0.45);
    expect(briar.position.x).toBeCloseTo(0);
});
