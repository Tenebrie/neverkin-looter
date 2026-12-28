import { describe, expect, it } from 'vitest';
import { createSmallFight } from '../../tests/support/smallFight.ts';
import type { AttackKind, SkillDef } from '../sim/content.ts';
import { quillRat } from './actors/quillRat.ts';
import { stray } from './actors/stray.ts';
import { giveBuff } from '../sim/buffs.ts';
import { dash } from './attacks/attackShapes.ts';

/** What hits of weapons do to monsters of the game, with rules and hits of our own. */
const hit = (damage: number, attack: AttackKind): SkillDef => ({
    ...{ windup: 0, recovery: 0.1, moveFactor: 1, area: { range: 20, arc: 6.3 }, attack },
    execute(ctx) {
        for (const target of ctx.targets()) void ctx.damage(target, damage);
    },
});
const lane = dash(5, 2);
const pass = {
    ...{ windup: 0, recovery: 0.3, moveFactor: 1, attack: 'heavy' },
    ...{ area: lane.area, carries: lane.carries },
    execute: (ctx) => lane.strike(ctx, 1, { onStruck() {} }),
} as SkillDef;

function meet() {
    const player = { team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 1000 } as const;
    const fight = createSmallFight({
        actors: {
            hero: { ...player, maxHealth: 1e6, skills: ['light', 'heavy', 'pass'] },
            rat: { ...quillRat, maxHealth: 100 },
            stray: { ...stray, maxHealth: 100 },
            post: { ...player, team: 'monsters', maxHealth: 1000, skills: [] },
        },
        skills: { light: hit(10, 'light'), heavy: hit(40, 'heavy'), pass },
    });
    fight.world.handling = {
        setBack: { light: 0.1, heavy: 0.1, from: 0.03, onHeavy: 0.5, reels: 0.8, breaks: 0.3 },
        knock: { light: 0.3, heavy: 0.7, onHeavy: 1 / 3 },
    };
    return fight;
}

describe('a rat that charges', () => {
    /** Hit in the middle of its charge. */
    const charge = async (slot?: 0 | 1) => {
        const { spawn, control, run } = meet();
        const hero = spawn('hero', [0, 0]);
        const rat = spawn('rat', [7, 0]);
        rat.facing = Math.PI;
        rat.action = { skill: 'charge', elapsed: 0, executed: false, aim: { x: 0, y: 0 } };
        const isCharging = () => rat.action?.skill === 'charge' && rat.action.executed;
        control(rat, () => ({ aim: { x: 0, y: 0 } }));
        expect(await run(1, () => isCharging() && rat.position.x < 5.8)).toBe(true);
        const { x } = rat.position;
        control(hero, () => (slot === undefined ? {} : { skill: slot }));
        await run(1 / 60);
        control(hero, () => ({}));
        await run(0.15);
        return { went: x - rat.position.x, isCharging: isCharging() };
    };

    it('goes on after a light hit, slower, and is stopped and pushed back by a heavy one', async () => {
        const free = await charge();
        const light = await charge(0);
        const heavy = await charge(1);
        expect(free.isCharging).toBe(true);
        expect(light.isCharging).toBe(true);
        expect(light.went).toBeLessThan(free.went * 0.95);
        expect(light.went).toBeGreaterThan(free.went * 0.4);
        expect(heavy.isCharging).toBe(false);
        expect(heavy.went).toBeLessThan(-0.3);
    });
});

it('stops a rat whose charge has just ended, rather than have it slide on', async () => {
    const slide = async (isHit: boolean) => {
        const { spawn, control, run } = meet();
        const hero = spawn('hero', [0, 0]);
        const rat = spawn('rat', [7, 0]);
        rat.facing = Math.PI;
        rat.action = { skill: 'charge', elapsed: 0, executed: false, aim: { x: 0, y: 0 } };
        control(rat, () => ({ aim: { x: 0, y: 0 } }));
        expect(await run(2, () => rat.action === null)).toBe(true);
        const { x } = rat.position;
        control(hero, (tick) => (isHit && tick === 0 ? { skill: 1 } : {}));
        await run(0.3);
        return rat.position.x - x;
    };
    expect(await slide(false)).toBeLessThan(-0.5);
    expect(await slide(true)).toBeGreaterThan(0.3);
});

it('has a Stray let go of whoever it took along, who gets away with the bump', async () => {
    const { spawn, control, run, events } = meet();
    const [taken, friend] = [spawn('hero', [4, 0]), spawn('hero', [4, 6])];
    const cart = spawn('stray', [0, 0]);
    control(cart, () => ({
        aim: { x: 9, y: 0 },
        ...(!cart.cooldowns['checkout'] && { skill: 1 }),
    }));
    expect(await run(3, () => taken.carriedBy !== undefined)).toBe(true);
    const before = events.length;
    control(friend, () => ({ skill: 1 }));
    await run(1 / 60);
    control(friend, () => ({}));
    expect(cart.action).toBeNull();
    await run(1);
    expect(taken.carriedBy).toBeUndefined();
    const tipped = events
        .slice(before)
        .filter((one) => one.type === 'hit' && one.target === taken.id);
    expect(tipped).toEqual([]);
});

it('pushes a rare a third as far', async () => {
    const push = async (isRare: boolean) => {
        const { spawn, control, run, content } = meet();
        const hero = spawn('hero', [0, 0]);
        const post = spawn('post', [2, 0]);
        if (isRare) giveBuff(content, post, 'rare', post.id);
        control(hero, (tick) => (tick === 0 ? { skill: 1 } : {}));
        await run(0.5);
        return post.position.x - 2;
    };
    expect(await push(false)).toBeCloseTo(0.7);
    expect(await push(true)).toBeCloseTo(0.7 / 3);
});

it('sends those out of the way whom someone dashes through', async () => {
    const { spawn, control, run } = meet();
    const hero = spawn('hero', [0, 0]);
    const [left, right] = [spawn('post', [2, 0.3]), spawn('post', [3, -0.3])];
    control(hero, (tick) => ({ aim: { x: 20, y: 0 }, ...(tick === 0 && { skill: 2 }) }));
    await run(0.6);
    expect(hero.position.x).toBeGreaterThan(3.5);
    expect(left.position.y - 0.3).toBeGreaterThan(0.5);
    expect(right.position.y + 0.3).toBeLessThan(-0.5);
    // Along with her, never towards where she came from.
    expect(left.position.x).toBeGreaterThan(2);
});
