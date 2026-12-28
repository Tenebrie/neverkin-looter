import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { giveBuff } from '../../sim/buffs.ts';
import { spawnEntity } from '../../sim/entities.ts';
import { getExperienceAt } from '../../sim/levels.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content } from '../gameContent.ts';
import { SKILLED_LEVEL } from '../../../tests/support/skilledLevel.ts';

it('keeps everyone in front of her until she stops, and closer together than before', async () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const briar = spawnActor(world, content, 'warden', { x: -6, y: 0 });
    briar.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
    const crowd = [
        [2.5, -1.2],
        [3.5, 0],
        [5, 1.2],
    ].map(([x = 0, y = 0]) => spawnActor(world, content, 'grunt', { x: x - 6, y }));
    for (const grunt of crowd) grunt.health = 1000;

    const slot = content.classes.warden.skills.indexOf('stampede');
    const input = { move: { x: 0, y: 0 }, aim: { x: 100, y: 0 } };
    await simulation.step(new Map([[briar.id, { ...input, skill: slot }]]));
    expect(briar.action?.skill).toBe('stampede');
    // Held for a while, then let go.
    for (let i = 0; i < 36; i++)
        await simulation.step(new Map([[briar.id, { ...input, skill: slot }]]));
    while (briar.action) await simulation.step(new Map([[briar.id, input]]));

    expect(briar.position.x).toBeGreaterThan(2);
    for (const { position } of crowd) {
        expect(position.x).toBeGreaterThan(briar.position.x);
        expect(Math.abs(position.y)).toBeLessThan(1);
    }
});

it('runs into a wall, which stops her, and crushes and stuns those she pushes, but not through it', async () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    // A room, a wall one cell thick from x = 1012 to 1014, and another room behind it.
    const dungeon = {
        origin: { x: 1000, y: 1000 },
        cell: 2,
        rows: ['#########', '#.....#.#', '#.....#.#', '#.....#.#', '#########'],
        entrance: { x: 1003, y: 1005 },
    };
    world.rift = { dungeon, props: [], openedAt: 0 };
    const briar = spawnActor(world, content, 'warden', { x: 1003, y: 1005 });
    briar.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
    const crowd = [-0.8, 0, 0.8].map((y) =>
        spawnActor(world, content, 'grunt', { x: 1006, y: 1005 + y }),
    );
    for (const grunt of crowd) grunt.health = 1000;

    const slot = content.classes.warden.skills.indexOf('stampede');
    const input = { move: { x: 0, y: 0 }, aim: { x: 1100, y: 1005 } };
    const start = new Map([[briar.id, { ...input, skill: slot }]]);
    await simulation.step(start);
    let ticks = 1;
    // Held all the way. The wall is what ends it.
    for (; briar.action && ticks < 120; ticks++) await simulation.step(start);
    expect(ticks).toBeLessThan(60);
    for (const grunt of crowd) {
        expect(grunt.buffs).toHaveProperty('stunned');
        expect(grunt.buffs).not.toHaveProperty('airborne');
        expect(grunt.action).toBeNull();
    }
    // It takes a moment before she can go again, even if it is still held.
    for (let i = 0; i < 30; i++) await simulation.step(start);
    expect(briar.action).toBeNull();

    for (const { position } of [briar, ...crowd]) expect(position.x).toBeLessThan(1012);
});

/** A room of 20 by 20 with nothing in it but walls around it, and Briar ready to run. */
function enterRoom(at: { x: number; y: number }) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const inside = Array.from({ length: 10 }, () => `#${'.'.repeat(10)}#`);
    const rows = ['#'.repeat(12), ...inside, '#'.repeat(12)];
    const dungeon = { origin: { x: 1000, y: 1000 }, cell: 2, rows, entrance: at };
    world.rift = { dungeon, props: [], openedAt: 0 };
    const briar = spawnActor(world, content, 'warden', at);
    briar.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
    const slot = content.classes.warden.skills.indexOf('stampede');
    return { world, simulation, briar, slot };
}

it.each([35, 50, 70, 90])('crashes into a wall at an angle of %i degrees', async (degrees) => {
    const { world, simulation, briar, slot } = enterRoom({ x: 1006, y: 1012 });
    const angle = (degrees * Math.PI) / 180;
    const aim = { x: 1006 + Math.cos(angle) * 100, y: 1012 + Math.sin(angle) * 100 };
    const near = { x: 1006 + Math.cos(angle) * 3, y: 1012 + Math.sin(angle) * 3 };
    const grunt = spawnActor(world, content, 'grunt', near);
    grunt.health = 1000;
    const input = { move: { x: 0, y: 0 }, aim, skill: slot };
    for (let i = 0; i < 90 && !('stunned' in grunt.buffs); i++)
        await simulation.step(new Map([[briar.id, input]]));
    // Where she met the wall, rather than in the corner that sliding along it leads to.
    expect(briar.position.x).toBeLessThan(1006 + 10 / Math.tan(angle) + 0.5);
    expect(grunt.buffs).toHaveProperty('stunned');
    expect(briar.action).toBeNull();
});

it('runs along a wall that she only brushes', async () => {
    const { simulation, briar, slot } = enterRoom({ x: 1003.5, y: 1020 });
    const input = { move: { x: 0, y: 0 }, aim: { x: 1103, y: 1030 }, skill: slot };
    for (let i = 0; i < 45; i++) await simulation.step(new Map([[briar.id, input]]));
    expect(briar.action?.skill).toBe('stampede');
    expect(briar.position.x).toBeGreaterThan(1010);
});

it('crashes as reliably when her turns arrive in bursts, or the button is let go at the wall', async () => {
    for (const burst of [1, 2, 3, 5])
        for (let held = 14; held < 60; held += 3) {
            const { world, simulation, briar, slot } = enterRoom({ x: 1010, y: 1012 });
            const grunt = spawnActor(world, content, 'grunt', { x: 1013, y: 1012 });
            grunt.health = 1000;
            const still = { move: { x: 0, y: 0 }, aim: { x: 1100, y: 1012 } };
            let hasTouched = false;
            for (let tick = 0; tick < 100; tick++) {
                const turns = Array.from({ length: tick % burst === 0 ? burst : 0 }, () =>
                    tick < held ? { ...still, skill: slot } : still,
                );
                await simulation.step(new Map([[briar.id, turns]]));
                hasTouched ||= (briar.impact?.share ?? 0) > 0.5;
            }
            // Mostly stunned for less long than this takes, so go by the damage of both hits.
            const crushed = 1000 - grunt.health > 40;
            expect({ burst, held, crushed }).toEqual({ burst, held, crushed: hasTouched });
        }
});

it('crushes whoever stands at the wall, also someone heavy', async () => {
    const { world, simulation, briar, slot } = enterRoom({ x: 1010, y: 1012 });
    const brute = spawnActor(world, content, 'brute', { x: 1021, y: 1012 });
    brute.health = 1000;
    const input = { move: { x: 0, y: 0 }, aim: { x: 1100, y: 1012 }, skill: slot };
    const losses: number[] = [];
    let before = brute.health;
    for (let i = 0; i < 60; i++) {
        await simulation.step(new Map([[briar.id, input]]));
        if (brute.health < before) losses.push(before - brute.health);
        before = brute.health;
    }
    expect(losses.length).toBeGreaterThanOrEqual(2);
});

it('hits everyone in her way at any speed, and pays for all of the way', async () => {
    const runWith = async (stacks: number) => {
        const world = createWorld(1);
        const simulation = createSimulation(content, world, strictHost);
        const briar = spawnActor(world, content, 'warden', { x: -10, y: 0 });
        briar.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
        if (stacks > 0) giveBuff(content, briar, 'rapidSlashes', briar.id, { stacks });
        giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
        const row = [-8, -4, 0, 4, 8].map((x) => spawnActor(world, content, 'grunt', { x, y: 0 }));
        for (const grunt of row) grunt.health = 1e6;
        const skill = content.classes.warden.skills.indexOf('stampede');
        const input = { move: { x: 0, y: 0 }, aim: { x: 100, y: 0 }, skill };
        // Until she is out of sap, or at the edge of the town.
        let ticks = 0;
        do await simulation.step(new Map([[briar.id, input]]));
        while (++ticks < 120 && briar.action);
        return { missed: row.filter(({ health }) => health === 1e6).length, ticks };
    };
    const usual = await runWith(0);
    expect(usual.missed).toBe(0);
    for (const stacks of [100, 475, 2000]) {
        const { missed, ticks } = await runWith(stacks);
        expect({ stacks, missed }).toEqual({ stacks, missed: 0 });
        expect(ticks).toBeLessThan(usual.ticks);
    }
});

it('ends at the portal, and hits nobody between the town and where she arrives', async () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    // Two rooms with a wall between them. She arrives in the right one.
    const row = `#${'.'.repeat(9)}##${'.'.repeat(9)}#`;
    const rows = ['#'.repeat(21), ...Array.from({ length: 19 }, () => row), '#'.repeat(21)];
    const dungeon = {
        ...{ origin: { x: 1000, y: 1000 }, cell: 2, rows },
        entrance: { x: 1034, y: 1030 },
    };
    const gate = { x: 0, y: 0 };
    const portal = spawnEntity(world, { kind: 'portal', position: gate }).id;
    world.rift = { dungeon, props: [], openedAt: 0, portal };
    const briar = spawnActor(world, content, 'warden', { x: -8, y: 0 });
    briar.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
    // In the other room, on the straight line between the portal and where she arrives.
    const asleep = [1008, 1014].map((x) => {
        const grunt = spawnActor(world, content, 'grunt', { x, y: (1030 * x) / 1034 });
        grunt.health = 1000;
        grunt.asleep = true;
        return grunt;
    });
    const before = asleep.map(({ position }) => ({ ...position }));
    const slot = content.classes.warden.skills.indexOf('stampede');
    const input = { move: { x: 0, y: 0 }, aim: { x: 2000, y: 0 }, skill: slot };
    let ticks = 0;
    for (; briar.position.x < 500 && ticks < 60; ticks++)
        await simulation.step(new Map([[briar.id, input]]));
    expect(briar.position.x).toBeGreaterThan(1000);
    for (let i = 0; i < 12; i++) await simulation.step(new Map([[briar.id, input]]));
    const after = asleep.map(({ health, position }) => ({ health, position }));
    expect(after).toEqual(before.map((position) => ({ health: 1000, position })));
});

it('ends with her hooves in the ground, whether or not she ran into something', async () => {
    for (const [hold, variant] of [
        [1, 'halt'],
        [90, 'crash'],
    ] as const) {
        const { simulation, briar, slot } = enterRoom({ x: 1006, y: 1012 });
        const still = { move: { x: 0, y: 0 }, aim: { x: 1100, y: 1012 } };
        const shown: unknown[] = [];
        for (let tick = 0; tick < 100; tick++) {
            const input = tick < hold ? { ...still, skill: slot } : still;
            const events = await simulation.step(new Map([[briar.id, input]]));
            for (const event of events) if (event.type === 'explosion') shown.push(event.variant);
        }
        expect(shown[0]).toBe(variant);
    }
});
