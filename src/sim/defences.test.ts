import { describe, expect, it } from 'vitest';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import {
    defend,
    getArmor,
    changeBarrier,
    getSettledBarrier,
    getEvasionCharges,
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

describe('evasion', () => {
    it('uses as many charges as a hit needs, and wastes what is left of the last one', () => {
        const { game, target, hit } = setup({ evasion: 15 });
        expect(getEvasionCharges(game, target)).toBe(2);
        expect(hit(4)).toMatchObject({ dealt: 0, evaded: 4, isEvaded: true });
        expect(getEvasionCharges(game, target)).toBe(1);
        expect(hit(40)).toMatchObject({ dealt: 25, evaded: 15, isEvaded: false });
        expect(getEvasionCharges(game, target)).toBe(0);
        expect(hit(4)).toMatchObject({ dealt: 4, evaded: 0, isEvaded: false });
    });

    it('takes two for a hit as large as both, and no third for what isn’t even a rounding error', () => {
        const { game, target, hit } = setup({ evasion: 0.1, evasionCharges: 5 });
        // Three times 0.1 is a little more than 0.3.
        expect(hit(0.1 * 3).isEvaded).toBe(true);
        expect(getEvasionCharges(game, target)).toBe(4);
    });

    it('goes before all else, so that a hit it takes completely wears nothing down', () => {
        const all = {
            evasion: 10,
            armor: 50,
            coldResistance: 50,
            physicalResistance: 50,
            barrier: 5,
        };
        const { target, hit } = setup(all);
        target.barrier = 5;
        hit(10);
        expect(target.ablation).toBeUndefined();
        expect(target.barrier).toBe(5);
        // 10 of 20 are left for armor, which halves that, and then for the resistance.
        const { evaded, resisted, dealt } = hit(20, { physical: 1 });
        expect([evaded, resisted, dealt]).toEqual([10, 2.5, 2.5]);
    });

    it('takes its part of every type alike', () => {
        const { hit } = setup({ evasion: 10 });
        expect(hit(40, { cold: 0.75, fire: 0.25 }).parts).toEqual({ cold: 15, fire: 5 });
    });

    it('brings charges back one after another, also in a fight, and sooner with recovery', () => {
        const plain = setup({ evasion: 10 });
        const springy = setup({ evasion: 10, evasionRecovery: 1 });
        const count = ({ game, target }: typeof plain) => getEvasionCharges(game, target);
        for (const { hit } of [plain, springy]) hit(20);
        plain.wait(3.9);
        expect(count(plain)).toBe(0);
        // Too much for no charge at all, but it is no reason to wait longer.
        plain.hit(100);
        plain.wait(0.2);
        expect(count(plain)).toBe(1);
        plain.wait(3.7);
        expect(count(plain)).toBe(1);
        plain.wait(0.3);
        expect(count(plain)).toBe(2);
        expect(plain.target.evasion).toBeUndefined();
        springy.wait(2.1);
        expect(count(springy)).toBe(1);
        springy.wait(2);
        expect(count(springy)).toBe(2);
    });

    it('lets hits below its threshold through without a charge', () => {
        const { game, target, hit } = setup({ evasion: 10, evasionThreshold: 5 });
        expect(hit(4.9)).toMatchObject({ dealt: 4.9, evaded: 0 });
        expect(getEvasionCharges(game, target)).toBe(2);
        expect(hit(5).isEvaded).toBe(true);
        expect(getEvasionCharges(game, target)).toBe(1);
    });

    it('has more charges with those from items, and none without any evasion', () => {
        const more = setup({ evasion: 10, evasionCharges: 1 });
        expect(getEvasionCharges(more.game, more.target)).toBe(3);
        const none = setup({ evasionCharges: 1, evasionThreshold: 5, evasionRecovery: 1 });
        expect(getEvasionCharges(none.game, none.target)).toBe(0);
        expect(none.hit(20)).toMatchObject({ dealt: 20, evaded: 0 });
        expect(none.target.evasion).toBeUndefined();
    });

    it('stays used while the item that it is from is off', () => {
        const { game, world, target, hit } = setup({ evasion: 10 });
        hit(20);
        for (let i = 0; i < 5 * TICK_RATE; i++) recover(content({}), world, target);
        expect(getEvasionCharges(content({}), target)).toBe(0);
        expect(getEvasionCharges(game, target)).toBe(1);
    });
});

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
    it('settles where it fades as fast as it is generated, half of the way every 3.5 s', () => {
        const { game, target, wait } = setup({ barrier: 25 });
        expect(getSettledBarrier(game, target)).toBe(25);
        expect(target.barrier).toBeUndefined();
        wait(3.5);
        expect(target.barrier).toBeCloseTo(12.5, 0);
        wait(3.5);
        expect(target.barrier).toBeCloseTo(18.75, 0);
        wait(30);
        expect(target.barrier).toBe(25);
        // From above as well, such as with what somebody gave.
        changeBarrier(target, 20);
        wait(3.5);
        expect(target.barrier).toBeCloseTo(35, 0);
        wait(30);
        expect(target.barrier).toBe(25);
    });

    it('generates a fifth of its stat a second when it is empty, right after a hit too', () => {
        const { target, hit, wait } = setup({ barrier: 25 });
        for (let i = 0; i < 4; i++) {
            target.barrier = 0;
            hit(100);
            wait(0.2);
            expect(target.barrier).toBeCloseTo(1, 1);
        }
    });

    it('fades more slowly and settles as much higher with retention, but is generated as fast', () => {
        const { game, target, wait } = setup({ barrier: 25, barrierRetention: 0.6 });
        expect(getSettledBarrier(game, target)).toBeCloseTo(40);
        wait(0.2);
        expect(target.barrier).toBeCloseTo(1, 1);
        // Half of the way takes as much longer, too.
        wait(3.47 * 1.6 - 0.2);
        expect(target.barrier).toBeCloseTo(20, 0);
        wait(60);
        expect(target.barrier).toBeCloseTo(40, 5);
    });

    it('takes what gets through all else, as far as there is some', () => {
        const { target, hit } = setup({ barrier: 30, armor: 50 });
        target.barrier = 8;
        expect(hit(10, { physical: 1 })).toMatchObject({ dealt: 5, shielded: 5 });
        expect(target.barrier).toBeCloseTo(3);
        expect(hit(20)).toMatchObject({ dealt: 20, shielded: 3 });
        expect(target.barrier).toBeUndefined();
        expect(hit(20)).toMatchObject({ dealt: 20, shielded: 0 });
    });

    it('fades away for someone without their own, and once the item is off', () => {
        const { world, target } = setup({});
        const wearing = content({ barrier: 25 });
        const pass = (game: Content, seconds: number) => {
            for (let i = 0; i < seconds * TICK_RATE; i++) recover(game, world, target);
        };
        changeBarrier(target, 10);
        pass(content({}), 3.5);
        expect(target.barrier).toBeCloseTo(5, 0);
        pass(content({}), 30);
        expect(target.barrier).toBeUndefined();
        // Taking an item off and on again brings nothing back at once.
        pass(wearing, 40);
        expect(target.barrier).toBe(25);
        pass(content({}), 7);
        pass(wearing, 1 / TICK_RATE);
        expect(target.barrier).toBeLessThan(8);
    });
});
