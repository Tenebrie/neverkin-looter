import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { isStunned } from '../sim/actorStats.ts';
import { getHarmLeft, giveBuff } from '../sim/buffs.ts';
import type { SimEvent } from '../sim/events.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Actor, SkillSlot } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { hindKick } from './skills/hindKick.ts';
import { SKILLED_LEVEL } from '../../tests/support/skilledLevel.ts';

// How skills work together: what one leaves on an enemy, another makes use of.

function arena(kind: 'warden' | 'hexdealer', spots: readonly (readonly [number, number])[]) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, kind, { x: 0, y: 0 });
    hero.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    const enemies = spots.map(([x, y]) => {
        const enemy = spawnActor(world, content, 'grunt', { x, y });
        enemy.health = 1e5;
        return enemy;
    });
    const events: SimEvent[] = [];
    const run = async (seconds: number, skill?: SkillSlot, aim = { x: 6, y: 0 }) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) {
            const input = { move: { x: 0, y: 0 }, aim };
            const wanted = skill === undefined ? input : { ...input, skill };
            events.push(...(await simulation.step(new Map([[hero.id, wanted]]))));
        }
    };
    const slotOf = (skill: string) =>
        (content.classes[kind].skills as readonly string[]).indexOf(skill);
    const give = (target: Actor, buff: string, stacks = 1) =>
        giveBuff(content, target, buff, hero.id, { stacks });
    return { world, hero, enemies, events, run, slotOf, give };
}

describe('someone judged', () => {
    /** What the explosion takes from someone beside them, who has nothing on them. */
    async function burst(conditions: readonly string[], dies = false) {
        const { enemies, events, run, give } = arena('hexdealer', [
            [6, 0],
            [6, 1.6],
        ]);
        const [judged, other] = enemies;
        if (!judged || !other) throw new Error('Nobody there');
        // Far from her, and held, so that they stay together.
        for (const enemy of enemies) give(enemy, 'immobilized');
        for (const name of conditions) give(judged, name);
        give(judged, 'judged');
        if (dies) {
            await run(0.1);
            judged.health = 0.01;
            give(judged, 'withered');
            await run(1);
        } else {
            // Kept fresh until just before.
            for (let i = 0; i < 7; i++) {
                for (const name of [...conditions, 'immobilized']) give(judged, name);
                give(other, 'immobilized');
                await run(1);
            }
        }
        // Not the lightning that it sets off, as it fills static buildup at once.
        const explosions = events.filter(
            (event) => event.type === 'explosion' && event.damageType !== 'static',
        );
        return { lost: 1e5 - other.health, explosions: explosions.length, judged };
    }

    it('explodes once when the time is up, and is judged no more', async () => {
        const { lost, explosions, judged } = await burst([]);
        expect(lost).toBeGreaterThan(0);
        expect(explosions).toBe(1);
        expect(judged.buffs).not.toHaveProperty('judged');
    });

    it('explodes once on death', async () => {
        const { lost, explosions } = await burst([], true);
        expect(lost).toBeGreaterThan(0);
        expect(explosions).toBe(1);
    });
});

it('The Devil has everyone share their conditions, but neither marks nor stuns', async () => {
    const { enemies, run, slotOf, give } = arena('hexdealer', [
        [5, -1.5],
        [6, 1.5],
        [7, 0],
    ]);
    const [first, second, third] = enemies;
    if (!first || !second || !third) throw new Error('Nobody there');
    give(first, 'withered');
    give(first, 'judged');
    give(second, 'pinned');
    give(third, 'frozen');
    await run(1 / 60, slotOf('theDevil'));
    await run(0.9);
    for (const { buffs } of enemies) {
        expect(buffs).toHaveProperty('withered');
        expect(buffs).toHaveProperty('pinned');
    }
    expect('judged' in second.buffs || 'judged' in third.buffs).toBe(false);
    expect('frozen' in first.buffs || 'frozen' in second.buffs).toBe(false);
});

it.each(['wounded', 'burning'])(
    'The Devil spreads what %s does, and not only its icon',
    async (name) => {
        const { hero, enemies, run, slotOf } = arena('hexdealer', [
            [5, -1],
            [6, 1],
        ]);
        const [had, got] = enemies;
        if (!had || !got) throw new Error('Nobody there');
        giveBuff(content, had, name, hero.id, { harm: 5000 });
        await run(1 / 60, slotOf('theDevil'));
        await run(0.9);
        expect(getHarmLeft(got.buffs[name])).toBeGreaterThan(1000);
        expect(getHarmLeft(got.buffs[name])).toBeCloseTo(getHarmLeft(had.buffs[name]));
    },
);

it('Withered takes more from whoever a stronger spell power gave it to', async () => {
    const lose = async (isArmed: boolean) => {
        const { hero, enemies, run, give } = arena('hexdealer', [[9, 0]]);
        // Her deck holds half of her spell power.
        if (!isArmed && hero.inventory) hero.inventory.worn = {};
        const [enemy] = enemies;
        if (!enemy) throw new Error('Nobody there');
        give(enemy, 'immobilized');
        give(enemy, 'withered');
        await run(2);
        return 1e5 - enemy.health;
    };
    const weak = await lose(false);
    expect(weak).toBeGreaterThan(0);
    expect(await lose(true)).toBeGreaterThan(weak);
});

it('Stampede tosses whoever she carried into the air, for a spear to catch', async () => {
    const { hero, enemies, run, slotOf, give } = arena('warden', [[4, 0]]);
    const [enemy] = enemies;
    if (!enemy) throw new Error('Nobody there');
    give(hero, 'sap', 100);
    const aim = { x: 40, y: 0 };
    await run(0.6, slotOf('stampede'), aim);
    for (let i = 0; i < 60 && !('airborne' in enemy.buffs); i++) await run(1 / 60, undefined, aim);
    expect(enemy.buffs).toHaveProperty('airborne');
    await run(1 / 60, 'secondary', aim);
    await run(0.9, undefined, aim);
    expect(enemy.buffs).toHaveProperty('pinned');
});

it('whatever stuns someone stops the attack that they had begun', async () => {
    for (const stun of ['stunned', 'airborne', 'dazed', 'frozen']) {
        const { hero, enemies, run, give } = arena('warden', [[1.2, 0]]);
        const [enemy] = enemies;
        for (let i = 0; i < 120 && !enemy?.action; i++) await run(1 / 60);
        if (!enemy?.action) throw new Error('It never attacked');
        const { health } = hero;
        give(enemy, stun);
        await run(0.5);
        expect(hero.health).toBeGreaterThanOrEqual(health);
    }
});

it('someone heavy flies too, once enough kicks have built it up, and can then be pinned', async () => {
    const { hero, world, run, slotOf } = arena('warden', []);
    hero.health = 1e6;
    const boss = spawnActor(world, content, 'unhugged', { x: 3, y: 0 });
    boss.health = 1e6;
    boss.stamina = 1e6;
    giveBuff(content, hero, 'sap', hero.id, { stacks: 50 });
    const built: number[] = [];
    for (let kick = 0; kick < 12 && !('airborne' in boss.buffs); kick++) {
        boss.position = { x: hero.position.x + 3, y: hero.position.y };
        hero.cooldowns = {};
        const aim = { ...boss.position };
        await run(0.05, slotOf('hindKick'), aim);
        await run(hindKick.windup + 0.05, undefined, aim);
        const { stacks } = boss.buffs['airborneBuildUp'] ?? {};
        if (stacks !== undefined) built.push(stacks);
        if (!('airborne' in boss.buffs)) await run(hindKick.recovery, undefined, aim);
    }
    expect(built.length).toBeGreaterThan(3);
    expect(built).toEqual(built.toSorted((a, b) => a - b));
    expect(isStunned(content, boss)).toBe(true);
    await run(hindKick.recovery, undefined, { ...boss.position });
    await run(0.05, 'secondary', { ...boss.position });
    await run(0.9);
    expect(boss.buffs).toHaveProperty('pinned');
});
