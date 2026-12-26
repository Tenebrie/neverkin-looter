import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import type { ActorDef, Content } from '../../sim/content.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content as game } from '../gameContent.ts';
import { toRadians } from '../defineSkill.ts';
import { EFFECT_SECONDS, QUILL_SPINES } from '../../client/render/renderer.ts';
import { FLIGHT } from '../quillFlight.ts';
import { quillShot } from './quillShot.ts';
import { quillVolley } from './quillVolley.ts';

const target: ActorDef = {
    team: 'players',
    radius: 0.5,
    moveSpeed: 0,
    acceleration: 1000,
    maxHealth: 100,
    skills: [],
};
// Three spines, 20 degrees apart, that fly 9 units in `FLIGHT` seconds.
const values = { damage: 10, spines: 3, width: 0.2, range: 9, spread: toRadians(40) };
const content: Content = {
    ...game,
    // The one with the fan.
    actors: { ...game.actors, quillRat: game.actors.flurryRat ?? target, target },
    skills: { ...game.skills, quillVolley: { ...quillVolley, windup: 0.2, values } },
};

const isHit = ({ health }: { health: number }) => health < 100;

it('stops in players only where they say that it touched them', async () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const rat = spawnActor(world, content, 'quillRat', { x: 0, y: 0 });
    rat.facing = 0;
    const player = spawnActor(world, content, 'target', { x: 5, y: 0 });
    simulation.addJudge(player.id);
    const aim = { x: 10, y: 0 };
    let asked: { hitId: number }[] = [];
    let hitAt: number | undefined;
    for (let tick = 0; tick < 3 * 60; tick++) {
        const verdicts = asked.map(({ hitId }) => ({ hitId, position: { ...player.position } }));
        const inputs = new Map([
            [rat.id, { move: { x: 0, y: 0 }, aim, ...(tick === 0 && { skill: 0 as const }) }],
            [player.id, { move: { x: 0, y: 0 }, aim, verdicts }],
        ]);
        const events = await simulation.step(inputs);
        asked = events.filter((event) => event.type === 'incoming');
        if (isHit(player)) hitAt ??= tick / 60;
    }
    // Once, when the spine has flown there, at 9 units in `FLIGHT` seconds.
    expect(player.health).toBeGreaterThan(85);
    expect(hitAt).toBeGreaterThan(0.2 + (4.3 / 9) * FLIGHT - 0.1);
    expect(hitAt).toBeLessThan(0.2 + (5.7 / 9) * FLIGHT + 0.1);
});

it('turns its back first, then fires a fan of spines that can be stood between', async () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const rat = spawnActor(world, content, 'quillRat', { x: 0, y: 0 });
    rat.facing = 0;
    const at = (degrees: number, distance: number) =>
        spawnActor(world, content, 'target', {
            x: Math.cos(toRadians(degrees)) * distance,
            y: Math.sin(toRadians(degrees)) * distance,
        });
    // On each of the three lines, one close by and one further away. Between two lines.
    const onLines = [at(-20, 3), at(0, 6), at(20, 3)];
    const between = at(10, 7);
    const behind = at(180, 3);
    const aim = { x: 10, y: 0 };
    const step = (skill?: number) =>
        simulation.step(
            new Map([[rat.id, { move: { x: 0, y: 0 }, aim, ...(skill === 0 && { skill }) }]]),
        );
    await step(0);
    for (let tick = 0; tick < 0.15 * 60; tick++) await step();
    // Nothing yet while it bristles.
    expect(onLines.map(isHit)).toEqual([false, false, false]);
    // The close ones are hit before the far one, soon after it fires.
    for (let tick = 0; tick < 0.4 * 60; tick++) await step();
    expect(onLines.map(isHit)).toEqual([true, false, true]);
    for (let tick = 0; tick < 1.2 * 60; tick++) await step();
    expect(onLines.map(isHit)).toEqual([true, true, true]);
    expect([between, behind].map(isHit)).toEqual([false, false]);
    // Once each, for about what a spine does.
    for (const { health } of onLines) expect(health).toBeGreaterThan(85);
});

it('comes one behind the other from a common quill rat, and a step aside avoids both', async () => {
    const world = createWorld(1);
    const played = { ...game, actors: { ...game.actors, target } };
    const simulation = createSimulation(played, world, strictHost);
    const rat = spawnActor(world, played, 'quillRat', { x: 0, y: 0 });
    rat.facing = 0;
    const [near, aside] = [
        { x: 3, y: 0 },
        { x: 3, y: 1.2 },
    ].map((spot) => spawnActor(world, played, 'target', spot));
    const hits: number[] = [];
    for (let tick = 0; tick < 3 * 60; tick++) {
        const input = { move: { x: 0, y: 0 }, aim: { x: 10, y: 0 } };
        const events = await simulation.step(
            new Map([[rat.id, { ...input, ...(tick === 0 && { skill: 0 as const }) }]]),
        );
        // Without the bleeding that they leave.
        for (const event of events)
            if (event.type === 'hit' && event.target === near?.id && event.amount > 3)
                hits.push(tick);
    }
    expect(hits).toHaveLength(2);
    expect(aside?.health).toBe(100);
});

it('flies as long as it is drawn', () => {
    expect(EFFECT_SECONDS.quills).toBeCloseTo(FLIGHT);
    expect(quillVolley.values?.spines).toBe(QUILL_SPINES);
    expect(EFFECT_SECONDS.quillShot).toBeCloseTo(FLIGHT + (quillShot.values?.apart ?? 0));
});
