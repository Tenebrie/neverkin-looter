import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { isStunned } from '../sim/actorStats.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { SimEvent } from '../sim/events.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Actor, SkillSlot } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { TAPPED } from './treeSap.ts';
import { hindKick } from './skills/hindKick.ts';
import { spearThrust } from './skills/spearThrust.ts';

// How skills work together: what one leaves on an enemy, another makes use of.

function arena(kind: 'sentinel' | 'hexdealer', spots: readonly (readonly [number, number])[]) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, kind, { x: 0, y: 0 });
    hero.experience = getExperienceAt(content.levels, 3);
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
        const explosions = events.filter(({ type }) => type === 'explosion');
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

    it('explodes harder with every condition, whatever it is', async () => {
        const amounts = [];
        for (const conditions of [[], ['slowed'], ['slowed', 'pinned']])
            amounts.push((await burst(conditions)).lost);
        const [none = 0, one = 0, two = 0] = amounts;
        expect(one).toBeGreaterThan(none);
        expect(two - one).toBeCloseTo(one - none);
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

it('Withered takes more from whoever a stronger spell power gave it to', async () => {
    const lose = async (kind: 'sentinel' | 'hexdealer') => {
        const { enemies, run, give } = arena(kind, [[9, 0]]);
        const [enemy] = enemies;
        if (!enemy) throw new Error('Nobody there');
        give(enemy, 'immobilized');
        give(enemy, 'withered');
        await run(2);
        return 1e5 - enemy.health;
    };
    const weak = await lose('sentinel');
    expect(weak).toBeGreaterThan(0);
    expect(await lose('hexdealer')).toBeGreaterThan(weak);
});

it('Stampede tosses whoever she carried into the air, for a spear to catch', async () => {
    const { hero, enemies, run, slotOf, give } = arena('sentinel', [[4, 0]]);
    const [enemy] = enemies;
    if (!enemy) throw new Error('Nobody there');
    give(hero, 'sap', 100);
    const aim = { x: 40, y: 0 };
    await run(0.6, slotOf('stampede'), aim);
    for (let i = 0; i < 60 && !('airborne' in enemy.buffs); i++) await run(1 / 60, undefined, aim);
    expect(enemy.buffs).toHaveProperty('airborne');
    await run(1 / 60, 'secondary', aim);
    await run(0.6, undefined, aim);
    expect(enemy.buffs).toHaveProperty('immobilized');
});

it('jabs draw sap from enemies that something holds', async () => {
    const gain = async (buff?: string) => {
        const { hero, enemies, run, give } = arena('sentinel', [[2.5, 0]]);
        const [enemy] = enemies;
        if (enemy && buff !== undefined) give(enemy, buff);
        await run(1 / 60, 0);
        await run(spearThrust.windup + 0.1);
        return hero.buffs.sap?.stacks ?? 0;
    };
    const free = await gain();
    expect((await gain('pinned')) - free).toBe(TAPPED);
    expect((await gain('immobilized')) - free).toBe(TAPPED);
});

it('whatever stuns someone stops the attack that they had begun', async () => {
    for (const stun of ['stunned', 'airborne', 'dazed', 'frozen']) {
        const { hero, enemies, run, give } = arena('sentinel', [[1.2, 0]]);
        const [enemy] = enemies;
        for (let i = 0; i < 120 && !enemy?.action; i++) await run(1 / 60);
        if (!enemy?.action) throw new Error('It never attacked');
        const { health } = hero;
        give(enemy, stun);
        await run(0.5);
        expect(hero.health).toBeGreaterThanOrEqual(health);
    }
});

it('someone heavy goes through Briar’s whole combo, but is never helpless', async () => {
    const { hero, world, run, slotOf } = arena('sentinel', []);
    hero.health = 1e5;
    const boss = spawnActor(world, content, 'unhugged', { x: 3, y: 0 });
    boss.health = 1e5;
    boss.stamina = 1e5;
    await run(0.05, slotOf('hindKick'));
    await run(hindKick.windup + 0.05);
    expect(boss.buffs).toHaveProperty('airborne');
    expect(isStunned(content, boss)).toBe(false);
    await run(hindKick.recovery);
    // Not asked for at once, as nobody is that quick.
    await run(0.1);
    await run(0.05, 'secondary');
    await run(0.6);
    // As for anyone else in the air, rather than only pinned.
    expect(boss.buffs).toHaveProperty('immobilized');
    expect(boss.buffs).not.toHaveProperty('airborne');
});
