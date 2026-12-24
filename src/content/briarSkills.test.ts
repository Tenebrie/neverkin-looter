import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { SimEvent } from '../sim/events.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { createSimulation } from '../sim/simulation.ts';
import { getSkillIn } from '../sim/skills.ts';
import type { Actor, SkillSlot } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

/** Briar with a weapon, and dummies that neither move nor die. */
function setUp(spots: readonly (readonly [number, number])[], weapon = 'ashSpear', sap = 100) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const briar = spawnActor(world, content, 'sentinel', { x: 0, y: 0 });
    briar.experience = getExperienceAt(content.levels, 5);
    const item = { id: 900, kind: weapon };
    briar.inventory = { bag: [], worn: { mainHand: item, offHand: item } };
    if (sap > 0) giveBuff(content, briar, 'sap', briar.id, { stacks: sap });
    const dummies = spots.map(([x, y]) => {
        const dummy = spawnActor(world, content, 'targetDummy', { x, y });
        dummy.health = 1e6;
        return dummy;
    });
    const events: SimEvent[] = [];
    const run = async (seconds: number, slot?: SkillSlot, aim = { x: 4, y: 0 }) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) {
            const input = { move: { x: 0, y: 0 }, aim };
            const asked = slot === undefined ? input : { ...input, skill: slot };
            events.push(...(await simulation.step(new Map([[briar.id, asked]]))));
        }
    };
    const slotOf = (skill: string): SkillSlot =>
        (content.classes.sentinel.skills as readonly string[]).indexOf(skill);
    // Not by their health, as dummies soon get it back.
    const lostBy = (dummy: Actor | undefined) =>
        events.reduce(
            (sum, event) =>
                event.type === 'hit' && event.target === dummy?.id ? sum + event.amount : sum,
            0,
        );
    const sapOf = () => briar.buffs.sap?.stacks ?? 0;
    const countHits = () => events.filter(({ type }) => type === 'hit').length;
    return { world, briar, dummies, events, run, slotOf, lostBy, sapOf, countHits };
}

it.each([
    ['ashSpear', 'aerialSlamFinish'],
    ['lightningStaff', 'aerialVolleyFinish'],
])('throws enemies up with every third hit of %s', async (weapon, finish) => {
    const { dummies, events, run } = setUp([[2.6, 0]], weapon, 0);
    const [dummy] = dummies;
    const isFinishing = () =>
        events.some((event) => event.type === 'skill' && event.skill === finish);
    for (let i = 0; i < 240 && !isFinishing(); i++) {
        expect(dummy?.buffs).not.toHaveProperty('airborne');
        await run(1 / 60, 0);
    }
    expect(isFinishing()).toBe(true);
    await run(0.4);
    expect(events.some((event) => event.type === 'explosion')).toBe(true);
});

it.each([
    ['ashSpear', 'aerialSlam'],
    ['lightningStaff', 'aerialVolley'],
])('gets 5 sap for each hit of %s and 10 for the third, however many are hit', async (weapon) => {
    const gain = async (count: number) => {
        const spots = Array.from({ length: count }, (_, i) => [2 + i * 0.05, 0] as const);
        const { briar, run, sapOf } = setUp(spots, weapon, 0);
        const gains: number[] = [];
        for (let attack = 0; attack < 3; attack++) {
            const before = sapOf();
            await run(1 / 60, 0);
            for (let i = 0; i < 120 && briar.action; i++) await run(1 / 60);
            gains.push(sapOf() - before);
        }
        return gains;
    };
    // One more may have risen by itself meanwhile.
    for (const count of [1, 8]) {
        const [first = 0, second = 0, third = 0] = await gain(count);
        for (const [got, wanted] of [
            [first, 5],
            [second, 5],
            [third, 10],
        ] as const)
            expect([wanted, wanted + 1, wanted + 2]).toContain(got);
    }
    expect(Math.max(...(await gain(0)))).toBeLessThanOrEqual(2);
});

it('boxes the closest enemy many times while held, harder and for more sap with spears in them', async () => {
    const box = async (spears: number) => {
        const { briar, dummies, events, run, slotOf, lostBy, sapOf } = setUp(
            [
                [2.6, 0.3],
                [1.8, 0],
            ],
            'ashSpear',
            0,
        );
        const [far, near] = dummies;
        const slot = slotOf('hoofboxing');
        await run(0.3, slot);
        for (let i = 0; i < 90; i++) {
            if (near && spears > 0)
                giveBuff(content, near, 'impaled', briar.id, { stacks: spears });
            await run(1 / 60, slot);
        }
        const hits = events.filter((e) => e.type === 'hit' && e.target === near?.id).length;
        expect(lostBy(far)).toBe(0);
        // She stays up for as long as the key is down, and no longer.
        expect(briar.action?.skill).toBe('hoofboxing');
        await run(1);
        expect(briar.action).toBeNull();
        return { hits, each: lostBy(near) / hits, sap: sapOf() };
    };
    const [plain, deep] = [await box(0), await box(4)];
    expect(plain.hits).toBeGreaterThan(8);
    expect(deep.each).toBeGreaterThan(plain.each * 1.3);
    expect(deep.sap).toBeGreaterThan(plain.sap + 4);
});

it('stuns the closest enemy with a single boop, which has to come back first', async () => {
    const { briar, dummies, run, slotOf, lostBy, countHits } = setUp([
        [2.6, 0.3],
        [1.8, 0],
    ]);
    const [far, near] = dummies;
    await run(1.5, slotOf('hoofboop'));
    expect(countHits()).toBe(1);
    expect(lostBy(near)).toBeGreaterThan(0);
    expect(far?.buffs).not.toHaveProperty('stunned');
    expect(briar.cooldowns).toHaveProperty('hoofboop');
});

it('slashes wider and for more sap each time while held, until the sap runs out', async () => {
    const { events, run, slotOf, sapOf } = setUp([]);
    await run(12, slotOf('guardiansFury'));
    const reaches = events.flatMap((event) =>
        event.type === 'skill' && event.skill === 'guardiansFury' ? [event.reach ?? 1] : [],
    );
    // 5, 6, 7 and so on out of 100, and what rises meanwhile.
    expect(reaches.length).toBeGreaterThanOrEqual(10);
    expect(reaches.slice(0, 8)).toEqual(reaches.slice(0, 8).toSorted((a, b) => a - b));
    expect(new Set(reaches.slice(0, 8)).size).toBe(8);
    expect(sapOf()).toBeLessThan(30);
});

it('cuts deepest at the far edge of a slash', async () => {
    const { dummies, run, slotOf, lostBy } = setUp([
        [1.3, 0],
        [3.4, 0],
    ]);
    await run(1 / 60, slotOf('guardiansFury'));
    await run(0.4);
    const [near, far] = dummies;
    expect(lostBy(near)).toBeGreaterThan(0);
    expect(lostBy(far)).toBeGreaterThan(lostBy(near) * 1.3);
});

it('leaves a spear in everyone it goes through, and pins only those in the air', async () => {
    const { briar, dummies, run, sapOf } = setUp([
        [3, 0],
        [6, 0],
    ]);
    const [first, second] = dummies;
    if (!first || !second) throw new Error('Nobody there');
    giveBuff(content, second, 'airborne', briar.id);
    await run(1 / 60, 'secondary');
    await run(0.8);
    expect(sapOf()).toBeLessThanOrEqual(92);
    for (const { buffs } of dummies) expect(buffs.impaled?.stacks).toBe(1);
    expect(first.buffs).not.toHaveProperty('pinned');
    expect(second.buffs).toHaveProperty('pinned');
    await run(1 / 60, 'secondary');
    await run(0.8);
    expect(first.buffs.impaled?.stacks).toBe(2);
});

it('throws a spear with any weapon, but harder with one in hand', () => {
    for (const [weapon, skill] of [
        ['ashSpear', 'pinningSpear'],
        ['lightningStaff', 'conjuredSpear'],
        ['harbourCutlass', 'conjuredSpear'],
    ] as const) {
        const { briar } = setUp([], weapon);
        expect(getSkillIn(content, briar, 'secondary')).toBe(skill);
    }
});

it('kicks out every spear, for damage each', async () => {
    const kick = async (spears: number) => {
        const { briar, dummies, run, slotOf, lostBy } = setUp([[1.8, 0]]);
        const [dummy] = dummies;
        if (dummy && spears > 0) giveBuff(content, dummy, 'impaled', briar.id, { stacks: spears });
        await run(1 / 60, slotOf('hindKick'));
        await run(0.7);
        expect(dummy?.buffs).not.toHaveProperty('impaled');
        return lostBy(dummy);
    };
    expect(await kick(5)).toBeGreaterThan((await kick(0)) * 2);
});

it('makes everyone in the roots bleed, and hits them only once', async () => {
    const { dummies, run, slotOf, countHits, lostBy } = setUp([
        [4, 0],
        [4.8, 0],
        [9, 0],
    ]);
    await run(1 / 60, slotOf('naturalNuisance'));
    await run(0.7);
    const [first, second, outside] = dummies;
    for (const dummy of [first, second])
        expect(dummy?.buffs.wounded?.stacks ?? 0).toBeGreaterThan(10);
    expect(lostBy(outside)).toBe(0);
    expect(countHits()).toBe(2);
});

it('lends her thorns against enemies in the Nature Reserve, also when they hit someone else', async () => {
    const hurt = async (isThere: boolean) => {
        const { world, briar, run, slotOf } = setUp([]);
        const friend = spawnActor(world, content, 'hexdealer', { x: 6, y: 0 });
        friend.health = 1e6;
        const grunt = spawnActor(world, content, 'grunt', { x: 7, y: 0 });
        grunt.health = 1e5;
        briar.health = 1e6;
        if (isThere) await run(1 / 60, slotOf('natureReserve'), { x: 7, y: 0 });
        await run(5, undefined, { x: 7, y: 0 });
        expect(friend.health).toBeLessThan(1e6);
        return 1e5 - grunt.health;
    };
    const without = await hurt(false);
    expect(await hurt(true)).toBeGreaterThan(without + 3);
});

it('takes less time to land with every throw that follows soon after', async () => {
    const { briar, dummies, run } = setUp([[3, 0]]);
    const [dummy] = dummies;
    if (!dummy) throw new Error('Nobody there');
    const lengths: number[] = [];
    for (let i = 0; i < 4; i++) {
        giveBuff(content, dummy, 'airborne', briar.id);
        lengths.push(dummy.buffs.airborne?.ticksLeft ?? 0);
        await run(2);
    }
    expect(lengths).toEqual(lengths.toSorted((a, b) => b - a));
    expect(lengths[3]).toBeLessThan((lengths[0] ?? 0) / 2);
    // And all of it is back after a while.
    await run(40);
    giveBuff(content, dummy, 'airborne', briar.id);
    expect(dummy.buffs.airborne?.ticksLeft).toBeGreaterThan((lengths[0] ?? 0) * 0.95);
});
