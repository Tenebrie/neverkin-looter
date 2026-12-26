import { expect, it } from 'vitest';
import type { Content, SkillDef } from '../../sim/content.ts';
import { createGround } from '../../sim/ground.ts';
import type { Vec2 } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { createViewBuilder } from './viewBuilder.ts';

const roll: SkillDef = {
    ...{ windup: 1, recovery: 0, moveFactor: 1, area: { range: 10, width: 2 } },
    vfx: { windup: 'area' },
    execute() {},
};

/** What warns of someone who is about to roll 10 units along x, half way through winding up. */
function warn(house?: Vec2) {
    const content: Content = {
        room: {
            ...{ width: 60, height: 60 },
            ...(house && { props: [{ kind: 'house', position: house }] }),
        },
        props: { house: { solid: { width: 2, depth: 4 }, isTall: true } },
        actors: {
            cart: {
                ...{ radius: 0.5, moveSpeed: 1, acceleration: 1, maxHealth: 10 },
                ...{ team: 'monsters', skills: ['roll'] },
            },
        },
        skills: { roll },
    };
    const cart = spawnActor(createWorld(1), content, 'cart', { x: 0, y: 0 });
    cart.facing = 0;
    const ground = createGround(content, createWorld(1));
    cart.action = { skill: 'roll', elapsed: 30, executed: false, aim: { x: 1, y: 0 } };
    return createViewBuilder(content, (from, to) => ground.findStop(from, to)).view(
        [cart],
        { x: 0, y: 0 },
        0,
    ).areas;
}

it('is a lane that fills up along its length', () => {
    const areas = warn();
    expect(areas).toMatchObject([
        { width: 2, facing: 0 },
        { width: 2, facing: 0 },
    ]);
    expect(areas[0]?.radius).toBe(10);
    expect(areas[1]?.radius).toBeCloseTo(5, 0);
});

it('ends at a wall', () => {
    expect(warn({ x: 6, y: 0 })[0]?.radius).toBeCloseTo(5, 1);
    expect(warn({ x: 6, y: 5 })[0]?.radius).toBe(10);
});
