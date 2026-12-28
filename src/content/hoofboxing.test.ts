import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { SimEvent } from '../sim/events.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { SkillSlot, Vec2 } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { SKILLED_LEVEL } from '../../tests/support/skilledLevel.ts';

function setUp(spots: readonly Vec2[]) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const briar = spawnActor(world, content, 'warden', { x: 0, y: 0 });
    briar.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    briar.chosenSkills = { 1: 'hoofboxing', 2: 'hoofboop' };
    const dummies = spots.map((spot) => {
        const dummy = spawnActor(world, content, 'targetDummy', spot);
        dummy.health = 1e6;
        return dummy;
    });
    const step = async (skill: SkillSlot | undefined, aim: Vec2, move = { x: 0, y: 0 }) => {
        const input = { move, aim, ...(skill !== undefined && { skill }) };
        return simulation.step(new Map([[briar.id, input]]));
    };
    const run = async (ticks: number, skill: SkillSlot | undefined, aim: Vec2, move?: Vec2) => {
        const events: SimEvent[] = [];
        for (let i = 0; i < ticks; i++) events.push(...(await step(skill, aim, move)));
        return events;
    };
    return { briar, dummies, run, step };
}
const countHits = (events: SimEvent[], id: number | undefined) =>
    events.filter((event) => event.type === 'hit' && event.target === id).length;

it('boxes whoever she has turned to while the key is held', async () => {
    const { briar, dummies, run } = setUp([
        { x: 1.8, y: 0 },
        { x: -1.8, y: 0 },
    ]);
    const [ahead, behind] = dummies;
    await run(40, 1, { x: 4, y: 0 });
    await run(20, 1, { x: -4, y: 0 });
    expect(briar.action?.skill).toBe('hoofboxing');
    expect(Math.abs(briar.facing)).toBeCloseTo(Math.PI);
    const events = await run(60, 1, { x: -4, y: 0 });
    expect({
        ahead: countHits(events, ahead?.id),
        behind: countHits(events, behind?.id) > 0,
    }).toEqual({ ahead: 0, behind: true });
});

it('reaches whoever she has walked up to while the key is held', async () => {
    const { briar, dummies, run } = setUp([{ x: 7, y: 0 }]);
    const [dummy] = dummies;
    await run(180, 1, { x: 20, y: 0 }, { x: 1, y: 0 });
    expect(briar.action?.skill).toBe('hoofboxing');
    expect(Math.abs((dummy?.position.x ?? 0) - briar.position.x)).toBeLessThan(3);
    expect(countHits(await run(60, 1, { x: 20, y: 0 }), dummy?.id)).toBeGreaterThan(0);
});

it('hits nobody while she winds up for boxing again', async () => {
    const early: number[] = [];
    // Whenever within a beat of its end the key goes down again.
    for (let held = 30; held < 60; held++) {
        const { briar, dummies, run, step } = setUp([{ x: 1.8, y: 0 }]);
        const aim = { x: 4, y: 0 };
        await run(held, 1, aim);
        for (let i = 0; i < 60 && briar.action; i++) await step(undefined, aim);
        for (let i = 0; i < 30; i++) {
            const events = await step(1, aim);
            if (briar.action?.executed) break;
            if (countHits(events, dummies[0]?.id) > 0) early.push(held);
        }
    }
    expect(early).toEqual([]);
});

it('stuns whom a boop hits', async () => {
    const { dummies, run } = setUp([{ x: 1.8, y: 0 }]);
    await run(28, 2, { x: 4, y: 0 });
    expect(dummies[0]?.buffs).toHaveProperty('stunned');
});
