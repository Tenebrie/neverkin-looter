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
const skills: Record<string, SkillDef> = {
    swung: toSkill(swing(LENGTH, WIDE)),
    thrust: toSkill(thrust(LENGTH, WIDE)),
    around: toSkill(swing(LENGTH, WIDE).allAround),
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

/** Where one attack of theirs hits someone thin, who stands so far away and so many degrees aside. */
async function tryHitting(kind: 'usual' | 'large', skill: string, spots: [number, number][]) {
    const { content, spawn, control, run, events } = createSmallFight({ actors, skills });
    const user = spawn(kind, [0, 0]);
    const posts = spots.map(([far, aside]) => {
        const angle = (aside * Math.PI) / 180;
        return spawn('post', [Math.cos(angle) * far, Math.sin(angle) * far]);
    });
    const slot = Object.keys(skills).indexOf(skill);
    control(user, (tick) => ({ aim: { x: 9, y: 0 }, ...(tick === 0 && { skill: slot }) }));
    await run(0.2);
    const used = events.find((event) => event.type === 'skill');
    if (!used) throw new Error('It was never used');
    return { hits: posts.map(({ health }) => health < 100), area: getUsedArea(content, used) };
}

it('hits as far and as wide as it says without more area', async () => {
    const spots: [number, number][] = [
        [LENGTH, 0],
        [LENGTH + 0.3, 0],
        [2, 40],
        [2, 55],
    ];
    for (const skill of ['swung', 'thrust'])
        expect((await tryHitting('usual', skill, spots)).hits).toEqual([true, false, true, false]);
});

it('swings twice as far and twice as wide over eight times the ground', async () => {
    const { hits, area } = await tryHitting('large', 'swung', [
        [LENGTH * 2, 0],
        [LENGTH * 2 + 0.3, 0],
        [LENGTH * 2, 85],
        [LENGTH * 2, 95],
    ]);
    expect(hits).toEqual([true, false, true, false]);
    // What everyone sees is told by the event.
    expect(area.range).toBeCloseTo(LENGTH * 2, 6);
    expect(area.arc).toBeCloseTo(Math.PI, 6);
});

it('thrusts further than it swings, and less wide', async () => {
    const { area: swung } = await tryHitting('large', 'swung', []);
    const { hits, area } = await tryHitting('large', 'thrust', [
        [LENGTH * 2.3, 0],
        [LENGTH, 80],
    ]);
    expect(hits).toEqual([true, false]);
    expect(area.range).toBeGreaterThan(swung.range);
    expect(area.arc).toBeGreaterThan(Math.PI / 2);
    expect(area.arc).toBeLessThan(swung.arc ?? 0);
});

it('only gets longer all around', async () => {
    const { hits, area } = await tryHitting('large', 'around', [
        [LENGTH * 2.8, 180],
        [LENGTH * 2.8 + 0.4, 180],
    ]);
    expect(hits).toEqual([true, false]);
    expect(area.arc).toBeCloseTo(Math.PI * 2, 9);
});
