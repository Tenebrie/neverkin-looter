import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { SkillContext } from '../sim/api.ts';
import { createSkillPrediction } from '../client/prediction.ts';
import type { SimEvent } from '../sim/events.ts';
import { createGroundSource } from '../sim/ground.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { getSkillChoice, placeSkill } from '../sim/skillChoice.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { ActorInput } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { SKILLED_LEVEL } from '../../tests/support/skilledLevel.ts';

const STILL = { x: 0, y: 0 };
/** The slot of Stitch. */
const STITCH = 4;

function setUp(
    spots: readonly (readonly [number, number])[],
    kind = 'targetDummy',
    rules = content,
) {
    const world = createWorld(1);
    const simulation = createSimulation(rules, world, strictHost);
    const moire = spawnActor(world, content, 'dancer', STILL);
    moire.chosenSkills = placeSkill(getSkillChoice(content, moire), 'glissade', 'dodge');
    moire.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    const enemies = spots.map(([x, y]) => {
        const enemy = spawnActor(world, content, kind, { x, y });
        enemy.health = 1e5;
        enemy.asleep = true;
        return enemy;
    });
    const events: SimEvent[] = [];
    const run = async (
        seconds: number,
        input: Partial<ActorInput> = {},
        others: readonly (readonly [number, ActorInput])[] = [],
    ) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) {
            const turn = { move: STILL, aim: { x: 6, y: 0 }, ...input };
            events.push(...(await simulation.step(new Map([[moire.id, turn], ...others]))));
        }
    };
    const lost = () =>
        enemies.map(({ id }) =>
            events.reduce(
                (sum, event) =>
                    event.type === 'hit' && event.target === id ? sum + event.amount : sum,
                0,
            ),
        );
    return { world, simulation, moire, enemies, events, run, lost };
}

describe('a pair stitched more than once', () => {
    it('still shares 30% of a hit', async () => {
        const { enemies, run, lost } = setUp([
            [4, 0],
            [4, 3],
        ]);
        for (let i = 0; i < 3; i++) {
            await run(1 / 60, { skill: STITCH });
            await run(1.1);
        }
        expect(enemies[0]!.buffs['stitched']).toBeDefined();
        const before = lost();
        // Until her needle has got there.
        await run(1 / 60, { skill: 0 });
        await run(0.5);
        const [first = 0, second = 0] = lost().map((now, i) => now - before[i]!);
        expect(first).toBeGreaterThan(0);
        expect(second / first).toBeCloseTo(0.3);
    });

    it('shares 30% when two Moirés stitched it', async () => {
        const { world, run, lost } = setUp([
            [4, 0],
            [4, 3],
        ]);
        const twin = spawnActor(world, content, 'dancer', { x: 0, y: -1 });
        const aim = { x: 4, y: 0 };
        await run(1 / 60, { skill: STITCH }, [[twin.id, { move: STILL, aim, skill: STITCH }]]);
        await run(0.6);
        const before = lost();
        // Until her needle has got there.
        await run(1 / 60, { skill: 0 });
        await run(0.5);
        const [first = 0, second = 0] = lost().map((now, i) => now - before[i]!);
        expect(second / first).toBeCloseTo(0.3);
    });
});

it('a Glissade through the portal is not taken back across the map', async () => {
    const { simulation, moire, run } = setUp([]);
    await run(1 / 60, { skill: 'dodge', move: { x: 1, y: 0 } });
    await run(0.45);
    simulation.interventions.openRift(moire, 1);
    const { x, y } = moire.position;
    await run(1 / 60, { skill: 'dodge' });
    await run(0.4);
    expect(Math.hypot(moire.position.x - x, moire.position.y - y)).toBeLessThan(8);
});

it('a second push, before the first has ended, also drags the stitched one', async () => {
    // Pushes to the right, and a moment later towards the camera.
    const shove = {
        ...content.skills.ribbonLash,
        async execute(ctx: SkillContext) {
            const [target] = ctx.opponents({ x: 4, y: 0 }, 3);
            if (!target) return;
            ctx.push(target, { x: 3, y: 0 }, 0.3);
            await ctx.wait(0.1);
            ctx.push(target, { x: 0, y: 3 }, 0.3);
        },
    };
    // Only pushed, without a charge of its own.
    const runt = { ...content.actors.runt, skills: ['bite'] as const };
    const changed = {
        ...content,
        actors: { ...content.actors, runt },
        skills: { ...content.skills, ribbonLash: shove },
    };
    const { enemies, run } = setUp(
        [
            [4, 0],
            [4, 3],
        ],
        'runt',
        changed,
    );
    await run(1 / 60, { skill: STITCH });
    await run(0.5);
    const before = enemies.map(({ position }) => ({ ...position }));
    await run(1 / 60, { skill: 0 });
    await run(0.8);
    const [first, second] = enemies.map(({ position }, i) => position.y - before[i]!.y);
    expect(first).toBeGreaterThan(2);
    expect(second).toBeGreaterThan(2);
});

it.each([
    ['joined as the server started', 0],
    ['joined half a round of the waltz later', 1080],
])(
    'a client that %s foresees exactly the hits that the server leaves to it',
    async (_, joinedAt) => {
        const results: { tick: number; foreseen: number; real: number }[] = [];
        for (const wait of [0.4, 0.7, 1, 1.3, 1.6]) {
            const { world, moire, enemies, events, run } = setUp([[3.4, 1.9]]);
            // The server has been running for a while when this client joins.
            world.tick = joinedAt;
            await run(1 / 60, { skill: 2, aim: { x: 4.5, y: 0 } });
            await run(wait);
            const shown: SimEvent[] = [];
            const prediction = createSkillPrediction(
                content,
                (event) => shown.push(event),
                () => createGroundSource(content)(world),
            );
            const action = { skill: 'pirouette', aim: { x: 6, y: 0 }, elapsed: 0, executed: true };
            for (let tick = joinedAt; tick < world.tick; tick++) prediction.tick(moire, enemies);
            prediction.start(moire, action, 0);
            await new Promise((resolve) => setTimeout(resolve, 5));
            const isCut = (event: SimEvent) =>
                event.type === 'hit' && event.source === moire.id && !('unforeseen' in event);
            const from = events.length;
            await run(1 / 60, { skill: 1 });
            await run(0.12);
            results.push({
                tick: world.tick,
                foreseen: shown.filter(isCut).length,
                real: events.slice(from).filter(isCut).length,
            });
        }
        for (const { foreseen, real } of results) expect(foreseen).toBe(real);
    },
);

it('a suit called in a rift dances near where it was asked to', async () => {
    const { world, simulation, moire, run } = setUp([]);
    await run(0.1);
    simulation.interventions.openRift(moire, 1);
    world.actors = world.actors.filter(({ id }) => id === moire.id);
    let furthest = 0;
    for (const angle of [0, 1, 2, 3, 4, 5]) {
        moire.cooldowns = {};
        const { x, y } = moire.position;
        const aim = { x: x + Math.cos(angle) * 6, y: y + Math.sin(angle) * 6 };
        await run(1 / 60, { skill: 2, aim });
        await run(0.5, { aim });
        const to = world.ties?.find(({ kind }) => kind === 'waltz')?.to;
        if (to && 'spot' in to)
            furthest = Math.max(furthest, Math.hypot(to.spot.x - x, to.spot.y - y));
    }
    expect(furthest).toBeGreaterThan(0);
    expect(furthest).toBeLessThan(12);
});

it('The Devil leaves nobody Stitched for good', async () => {
    const { world, enemies, run } = setUp([
        [4, 0],
        [4, 2],
        [5, -1.5],
    ]);
    await run(1 / 60, { skill: STITCH });
    await run(0.3);
    const dealer = spawnActor(world, content, 'hexdealer', { x: 0, y: 2 });
    dealer.experience = getExperienceAt(content.levels, 10);
    const slot = content.classes.hexdealer.skills.indexOf('theDevil');
    const card = { move: STILL, aim: { x: 4, y: 0.5 } };
    await run(1 / 60, {}, [[dealer.id, { ...card, skill: slot }]]);
    await run(1, {}, [[dealer.id, card]]);
    await run(20);
    expect(world.ties).toEqual([]);
    for (const { buffs } of enemies) expect(buffs['stitched']).toBeUndefined();
});
