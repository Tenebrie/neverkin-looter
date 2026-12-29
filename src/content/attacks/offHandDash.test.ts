import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { NO_STEPS } from '../../../tests/support/noSteps.ts';
import { SKILLED_LEVEL } from '../../../tests/support/skilledLevel.ts';
import type { Content, ItemDef } from '../../sim/api.ts';
import { giveBuff } from '../../sim/buffs.ts';
import { spawnEntity } from '../../sim/entities.ts';
import { getExperienceAt } from '../../sim/levels.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content as game } from '../gameContent.ts';
import type { WeaponKind } from '../weaponKinds.ts';

const make = (kind: WeaponKind): ItemDef => {
    const found = Object.values(game.items ?? {}).find(({ weapon }) => weapon?.kind === kind)!;
    return { ...found, weapon: { ...found.weapon!, damage: { min: 10, max: 10 }, speed: 1 } };
};
const content: Content = {
    ...game,
    items: { ...game.items, sword: make('sword'), rapier: make('rapier') },
};
const ENTRANCE = { x: 1034, y: 1030 };

/** Dashes into the portal in town, and returns how far from the entrance of the rift that takes her. */
async function dashThroughPortal([mainHand, offHand]: readonly [WeaponKind, WeaponKind]) {
    const world = createWorld(1);
    world.handling = NO_STEPS;
    const simulation = createSimulation(content, world, strictHost);
    const row = `#${'.'.repeat(9)}##${'.'.repeat(9)}#`;
    const rows = ['#'.repeat(21), ...Array.from({ length: 19 }, () => row), '#'.repeat(21)];
    const dungeon = { origin: { x: 1000, y: 1000 }, cell: 2, rows, entrance: ENTRANCE };
    const portal = spawnEntity(world, { kind: 'portal', position: { x: 0, y: 0 } }).id;
    world.rift = { dungeon, props: [], openedAt: 0, portal };
    const reach = content.entities!.portal!.reach!;
    const briar = spawnActor(
        world,
        content,
        'warden',
        { x: -reach - 0.7, y: 0 },
        { body: 'human' },
    );
    briar.experience = getExperienceAt(game.levels, SKILLED_LEVEL);
    briar.inventory = {
        bag: [],
        worn: { mainHand: { id: 900, kind: mainHand }, offHand: { id: 901, kind: offHand } },
    };
    giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
    const input = { move: { x: 0, y: 0 }, aim: { x: 3000, y: 0 } };
    const skill = game.classes.warden.skills.indexOf('guardiansFury');
    let arrivedAt: { x: number; y: number } | undefined;
    for (let tick = 0; tick < 60; tick++) {
        await simulation.step(new Map([[briar.id, tick === 0 ? { ...input, skill } : input]]));
        if (briar.position.x > 500) arrivedAt ??= { ...briar.position };
    }
    if (!arrivedAt) throw new Error('She never got into the portal');
    return Math.hypot(briar.position.x - arrivedAt.x, briar.position.y - arrivedAt.y);
}

it.each([
    ['rapier', 'sword'],
    ['sword', 'rapier'],
] as const)('a dash with a %s and a %s ends at the portal that it leads into', async (...held) => {
    expect(await dashThroughPortal(held)).toBeLessThan(0.1);
});
