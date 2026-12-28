import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { giveBuff } from '../../sim/buffs.ts';
import { spawnEntity } from '../../sim/entities.ts';
import { getExperienceAt } from '../../sim/levels.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content } from '../gameContent.ts';
import { SKILLED_LEVEL } from '../../../tests/support/skilledLevel.ts';

/**
 * As "ends at the portal, and hits nobody between the town and where she arrives", but she stops charging
 * just before the portal, by letting go of the key or with a dodge, and gets in with what is left of her speed.
 */
async function enterPortal(heldTicks: number, then: 'letGo' | 'dodge') {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const row = `#${'.'.repeat(9)}##${'.'.repeat(9)}#`;
    const rows = ['#'.repeat(21), ...Array.from({ length: 19 }, () => row), '#'.repeat(21)];
    const dungeon = {
        ...{ origin: { x: 1000, y: 1000 }, cell: 2, rows },
        entrance: { x: 1034, y: 1030 },
    };
    const portal = spawnEntity(world, { kind: 'portal', position: { x: 0, y: 0 } }).id;
    world.rift = { dungeon, props: [], openedAt: 0, portal };
    const briar = spawnActor(world, content, 'warden', { x: -12, y: 0 });
    briar.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
    const asleep = [1008, 1014].map((x) => {
        const grunt = spawnActor(world, content, 'grunt', { x, y: (1030 * x) / 1034 });
        grunt.health = 1000;
        grunt.asleep = true;
        return grunt;
    });
    const before = asleep.map(({ position }) => ({ ...position }));
    const slot = content.classes.warden.skills.indexOf('stampede');
    const input = { move: { x: 1, y: 0 }, aim: { x: 2000, y: 0 } };
    let stoppedAt: number | undefined;
    for (let tick = 0; tick < 90; tick++) {
        const skill = tick < heldTicks ? slot : then === 'dodge' ? ('dodge' as const) : undefined;
        const now = skill === undefined ? input : { ...input, skill };
        await simulation.step(new Map([[briar.id, now]]));
        if (briar.action?.skill !== 'stampede' && tick > 5) stoppedAt ??= briar.position.x;
        if (briar.position.x > 500) break;
    }
    const hasArrived = briar.position.x > 500;
    for (let i = 0; i < 12; i++)
        await simulation.step(new Map([[briar.id, { ...input, move: { x: 0, y: 0 } }]]));
    const isUntouched = asleep.every(
        ({ health, position }, index) =>
            health === 1000 && position.x === before[index]?.x && position.y === before[index].y,
    );
    return {
        heldTicks,
        stoppedAt,
        hasArrived,
        isUntouched,
        left: asleep.map(({ health, asleep: sleeps }) => ({ health, sleeps })),
    };
}

it.each(['letGo', 'dodge'] as const)(
    'a charge that ended just before the portal (%s) hits nobody in the rift on the way',
    async (then) => {
        const wrong = [];
        let arrived = 0;
        for (let held = 20; held < 60; held++) {
            const result = await enterPortal(held, then);
            if (result.hasArrived) arrived++;
            if (!result.isUntouched) wrong.push(result);
        }
        expect(arrived).toBeGreaterThan(0);
        expect(wrong).toEqual([]);
    },
);
