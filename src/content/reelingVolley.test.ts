import { expect, it } from 'vitest';
import { createSmallFight } from '../../tests/support/smallFight.ts';
import type { SkillDef } from '../sim/content.ts';
import { quillRat } from './actors/quillRat.ts';
import { quillShot } from './skills/quillShot.ts';

const blow = (damage: number): SkillDef => ({
    ...{ windup: 0, recovery: 0.1, moveFactor: 1, area: { range: 20, arc: 6.3 }, attack: 'heavy' },
    execute(ctx) {
        for (const target of ctx.targets()) void ctx.damage(target, damage);
    },
});
const values = { damage: 2, spines: 5, apart: 0.2, width: 0.2, range: 9 };

/** A rat shakes spines loose, and is hit right after the first. Returns how many of them hit the hero, and when it reeled. */
async function volley(slot?: 0) {
    const fight = createSmallFight({
        actors: {
            hero: {
                ...{ team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 1000 },
                ...{ maxHealth: 1e6, skills: ['blow'] },
            },
            rat: { ...quillRat, maxHealth: 100 },
        },
        skills: { blow: blow(60), quillShot: { ...quillShot, values } },
    });
    fight.world.handling = {
        setBack: { light: 0.1, heavy: 0.1, from: 0.03, onHeavy: 0.5, reels: 0.8, breaks: 0.3 },
        knock: { light: 0, heavy: 0 },
    };
    const hero = fight.spawn('hero', [0, 0]);
    const rat = fight.spawn('rat', [5, 0]);
    rat.facing = Math.PI;
    fight.control(rat, (tick) => ({ aim: { x: 0, y: 0 }, ...(tick === 0 && { skill: 0 }) }));
    fight.control(hero, () => ({}));
    expect(await fight.run(1, () => rat.action?.executed === true)).toBe(true);
    const isUsing = () => rat.action?.skill === 'quillShot';
    fight.control(hero, (tick) => (tick === 0 && slot !== undefined ? { skill: slot } : {}));
    await fight.run(2 / 60);
    const reels = (rat.reel?.left ?? 0) / 60;
    const isStillShooting = isUsing();
    await fight.run(2);
    const spines = fight.events.filter((one) => one.type === 'hit' && one.target === hero.id);
    return { reels, isStillShooting, spines: spines.length };
}

it('a rat that reels from a hard hit shakes no more spines loose', async () => {
    const free = await volley();
    expect(free.spines).toBe(values.spines);
    const hit = await volley(0);
    // It took more than half of its health, so it reels for longer than the rest of the volley takes.
    expect(hit.reels).toBeGreaterThan(0.7);
    // The one that had left by then may still fly on.
    expect(hit).toMatchObject({ isStillShooting: false, spines: 1 });
});
