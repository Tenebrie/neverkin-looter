import { expect, it } from 'vitest';
import { createSmallFight } from '../../../tests/support/smallFight.ts';
import type { ActorDef, Content, SkillDef } from '../../sim/content.ts';
import { getUsedArea } from '../../sim/skills.ts';
import type { AttackShape } from './attackShapes.ts';
import { swing, thrust } from './attackShapes.ts';

const toSkill = (shape: AttackShape): SkillDef => ({
    ...{ windup: 0, recovery: 0.1, moveFactor: 1, area: shape.area },
    execute: (ctx) => shape.strike(ctx, 1, { onStruck: () => undefined }),
});
const LENGTH = 3;
const WIDE = 90;
/** How wide a thrust is, in metres. */
const LANE = 1;
const skills: Record<string, SkillDef> = {
    swung: toSkill(swing(LENGTH, WIDE)),
    thrust: toSkill(thrust(LENGTH, LANE)),
    around: toSkill(swing(LENGTH, WIDE).allAround),
    thrustAround: toSkill(thrust(LENGTH, LANE).allAround),
};
const fighter = (areaOfEffect: number): ActorDef => ({
    ...{ team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 1000 },
    ...{ maxHealth: 100, skills: Object.keys(skills), stats: { areaOfEffect } },
});
const RADIUS = 0.1;
const post: ActorDef = {
    ...{ team: 'monsters', radius: RADIUS, moveSpeed: 0, acceleration: 1000 },
    ...{ maxHealth: 100, skills: [] },
};
const actors: Content['actors'] = { usual: fighter(0), large: fighter(7), post };

type Spot = readonly [x: number, y: number];
/** So far away and so many degrees aside. */
const turnTo = (far: number, aside: number): Spot => {
    const angle = (aside * Math.PI) / 180;
    return [Math.cos(angle) * far, Math.sin(angle) * far];
};

/** Which of those spots, ahead and to the right, one attack of theirs hits someone thin at. */
async function tryHitting(kind: 'usual' | 'large', skill: string, spots: readonly Spot[]) {
    const { content, spawn, control, run, events } = createSmallFight({ actors, skills });
    const user = spawn(kind, [0, 0]);
    const posts = spots.map((spot) => spawn('post', spot));
    const slot = Object.keys(skills).indexOf(skill);
    control(user, (tick) => ({ aim: { x: 9, y: 0 }, ...(tick === 0 && { skill: slot }) }));
    await run(0.2);
    const used = events.find((event) => event.type === 'skill');
    if (!used) throw new Error('It was never used');
    return { hits: posts.map(({ health }) => health < 100), area: getUsedArea(content, used) };
}

it('swings as far and as wide as it says without more area', async () => {
    const { hits } = await tryHitting('usual', 'swung', [
        turnTo(LENGTH, 0),
        turnTo(LENGTH + 0.3, 0),
        turnTo(2, 40),
        turnTo(2, 55),
    ]);
    expect(hits).toEqual([true, false, true, false]);
});

it('thrusts along a lane that is as wide everywhere', async () => {
    const [inside, outside] = [LANE / 2, LANE / 2 + 0.2];
    const { hits } = await tryHitting('usual', 'thrust', [
        [LENGTH, 0],
        [LENGTH + 0.3, 0],
        [0.7, inside],
        [0.7, outside],
        [LENGTH - 0.2, -inside],
        [LENGTH - 0.2, -outside],
    ]);
    expect(hits).toEqual([true, false, true, false, true, false]);
});

it('swings twice as far and twice as wide over eight times the ground', async () => {
    const { hits, area } = await tryHitting('large', 'swung', [
        turnTo(LENGTH * 2, 0),
        turnTo(LENGTH * 2 + 0.3, 0),
        turnTo(LENGTH * 2, 85),
        turnTo(LENGTH * 2, 95),
    ]);
    expect(hits).toEqual([true, false, true, false]);
    // What everyone sees is told by the event.
    expect(area.range).toBeCloseTo(LENGTH * 2, 6);
    expect(area.arc).toBeCloseTo(Math.PI, 6);
});

it('thrusts mostly further over eight times the ground', async () => {
    const { area } = await tryHitting('large', 'thrust', []);
    const { range = 0, width = 0 } = area;
    expect(range * width).toBeCloseTo(LENGTH * LANE * 8, 6);
    expect(width).toBeGreaterThan(LANE * 1.2);
    expect(range / LENGTH).toBeGreaterThan(width / LANE);
    const { hits } = await tryHitting('large', 'thrust', [
        [range, 0],
        [range + 0.3, 0],
        [LENGTH, width / 2],
        [LENGTH, width / 2 + 0.2],
    ]);
    expect(hits).toEqual([true, false, true, false]);
});

it('only gets longer all around, whatever the weapon', async () => {
    for (const skill of ['around', 'thrustAround']) {
        const { hits, area } = await tryHitting('large', skill, [
            turnTo(LENGTH * 2.8, 180),
            turnTo(LENGTH * 2.8 + 0.4, 180),
        ]);
        expect(hits).toEqual([true, false]);
        expect(area.arc).toBeCloseTo(Math.PI * 2, 9);
    }
});
