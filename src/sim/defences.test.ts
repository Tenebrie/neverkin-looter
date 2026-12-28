import { describe, expect, it } from 'vitest';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import {
    defend,
    getArmor,
    getBarrier,
    getResistance,
    getResistanceFactor,
    getResistanceLeft,
    recover,
    reduceByArmor,
} from './defences.ts';
import type { DamageMix, StatLine } from './stats.ts';
import { createWorld, spawnActor } from './world.ts';

const content = (stats: StatLine): Content => ({
    room: { width: 10, height: 10 },
    actors: {
        // A factor of 25: each point of resistance holds 25 damage.
        target: {
            team: 'monsters',
            radius: 0.5,
            moveSpeed: 1,
            acceleration: 1,
            maxHealth: 2500,
            stats,
            skills: [],
        },
    },
    skills: {},
    buffs: { melting: { maxStacks: 5, armorFactor: 0.5 } },
});

function setup(stats: StatLine) {
    const world = createWorld(1);
    const game = content(stats);
    const target = spawnActor(world, game, 'target', { x: 0, y: 0 });
    const hit = (amount: number, types: DamageMix = { cold: 1 }) =>
        defend(game, world, target, amount, types);
    const wait = (seconds: number) => {
        for (let i = 0; i < seconds * TICK_RATE; i++) {
            world.tick++;
            recover(game, world, target);
        }
    };
    return { game, world, target, hit, wait };
}

describe('armor', () => {
    it('takes more off small hits than big ones', () => {
        expect(reduceByArmor(50, 10)).toBeCloseTo(5);
        expect(reduceByArmor(50, 100)).toBeCloseTo(100 * (1 - 50 / 550));
    });

    it('works against physical and kinetic hits only, and melts away', () => {
        const { game, target, hit } = setup({ armor: 50 });
        expect(hit(10, { physical: 1 }).dealt).toBeCloseTo(5);
        expect(hit(10, { kinetic: 0.5, fire: 0.5 }).dealt).toBeCloseTo(5 * (1 - 50 / 75) + 5);
        target.buffs = { melting: { stacks: 2, ticksLeft: Infinity, source: 0 } };
        expect(getArmor(game, target)).toBe(12.5);
    });
});

describe('resistances', () => {
    it('take their share of a hit, and wear down by what they took', () => {
        const { game, target, hit } = setup({ coldResistance: 50 });
        expect(getResistanceFactor(game, target)).toBe(25);
        const { dealt, resisted } = hit(100);
        expect(dealt).toBeCloseTo(50);
        expect(resisted).toBeCloseTo(50);
        expect(getResistance(game, target, 'cold')).toBeCloseTo(48);
        expect(hit(100).dealt).toBeCloseTo(52);
    });

    it('take away whole hits above 100, until they have worn down to it', () => {
        const { game, target, hit } = setup({ coldResistance: 200 });
        // 100 points above 100, of 25 each.
        for (let i = 0; i < 25; i++) expect(hit(100).dealt).toBe(0);
        expect(getResistance(game, target, 'cold')).toBeCloseTo(100);
        // 100 still takes all of a hit, and the next one gets through.
        expect(hit(100).dealt).toBeCloseTo(0);
        expect(hit(100).dealt).toBeCloseTo(4);
    });

    it('hold resistance times factor in all, however it is spent', () => {
        const { game, target, hit } = setup({ coldResistance: 150, fireResistance: 40 });
        expect(getResistanceLeft(game, target, 'cold')).toBe(150 * 25);
        let resisted = 0;
        for (let i = 0; i < 4000; i++) resisted += hit(20).resisted;
        expect(resisted).toBeCloseTo(150 * 25, -1);
        // Each type wears down on its own.
        expect(getResistance(game, target, 'fire')).toBe(40);
    });

    it('make up for negative ones with more damage', () => {
        const { hit } = setup({ coldResistance: -50 });
        expect(hit(100).dealt).toBeCloseTo(150);
    });

    it('come after armor, which so saves them some wear', () => {
        const { game, target, hit } = setup({ armor: 50, physicalResistance: 50 });
        // Half of 10 is left after armor, and the resistance takes half of that.
        expect(hit(10, { physical: 1 })).toMatchObject({ dealt: 2.5, resisted: 2.5 });
        expect(getResistance(game, target, 'physical')).toBeCloseTo(49.9);
        // Each part of a hit is on its own, and nothing but its own resistance works on fire.
        expect(hit(20, { kinetic: 0.5, fire: 0.5 }).parts).toEqual({ kinetic: 5, fire: 10 });
    });

    it('hold more with fortitude, take no more of the first hit, and refill as many points', () => {
        const plain = setup({ kineticResistance: 50 });
        const stubborn = setup({ kineticResistance: 50, fortitude: 1 });
        for (const { hit } of [plain, stubborn])
            expect(hit(1000, { kinetic: 1 }).dealt).toBeCloseTo(500);
        const left = ({ game, target }: typeof plain) => getResistance(game, target, 'kinetic');
        expect([left(plain), left(stubborn)]).toEqual([30, 40]);
        expect(getResistanceLeft(plain.game, plain.target, 'kinetic')).toBe(30 * 25);
        expect(getResistanceLeft(stubborn.game, stubborn.target, 'kinetic')).toBe(40 * 50);
        for (const { wait } of [plain, stubborn]) wait(4);
        expect(left(plain)).toBeCloseTo(35, 0);
        expect(left(stubborn)).toBeCloseTo(45, 0);
    });

    it('refill after a pause without hits of their type, faster only with the recovery that is about them', () => {
        const plain = setup({ coldResistance: 50 });
        const quick = setup({ coldResistance: 50, naturalResistanceRecovery: 1 });
        const healthy = setup({ coldResistance: 50, naturalHealthRecovery: 125 });
        for (const { hit } of [plain, quick, healthy]) hit(1000);
        plain.wait(2.9);
        expect(getResistance(plain.game, plain.target, 'cold')).toBeCloseTo(30);
        // Then 5 points a second.
        plain.wait(1.1);
        expect(getResistance(plain.game, plain.target, 'cold')).toBeCloseTo(35, 0);
        healthy.wait(4);
        expect(getResistance(healthy.game, healthy.target, 'cold')).toBeCloseTo(35, 0);
        // Twice as fast.
        quick.wait(4);
        expect(getResistance(quick.game, quick.target, 'cold')).toBeCloseTo(40, 0);
        plain.wait(10);
        expect(plain.target.ablation).toBeUndefined();
    });
});

describe('barrier', () => {
    it('takes what gets through first, and fills up again after a pause', () => {
        const { game, target, hit, wait } = setup({ barrier: 30 });
        expect(hit(20).shielded).toBe(20);
        const { dealt, shielded } = hit(20);
        expect([dealt, shielded]).toEqual([20, 10]);
        expect(getBarrier(game, target)).toBe(0);
        wait(4);
        expect(getBarrier(game, target)).toBeLessThan(1);
        wait(2);
        expect(getBarrier(game, target)).toBeCloseTo(30);
    });

    it('stays as empty as it was while there is none, and while it is smaller', () => {
        const { world, target, hit } = setup({ barrier: 30 });
        const [none, small, whole] = [
            content({}),
            content({ barrier: 5 }),
            content({ barrier: 30 }),
        ];
        hit(20);
        for (const other of [none, small]) {
            for (let i = 0; i < 3; i++) {
                world.tick++;
                recover(other, world, target);
            }
            expect(getBarrier(other, target)).toBe(other === none ? 0 : 5);
            expect(getBarrier(whole, target)).toBe(10);
        }
        // Then fills up as it always does.
        for (let i = 0; i < 6 * TICK_RATE; i++) {
            world.tick++;
            recover(whole, world, target);
        }
        expect(getBarrier(whole, target)).toBe(30);
        expect(target.barrier).toBeUndefined();
    });
});
