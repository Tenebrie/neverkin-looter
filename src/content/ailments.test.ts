import { describe, expect, it } from 'vitest';
import type { AilmentContext, BuffContext, Power } from '../sim/api.ts';
import type { StaticNumbers } from './ailments.ts';
import { burn, chill, defineStatic, openWounds, poison, poisoned, stagger } from './ailments.ts';

/** Someone to be hit, with buffs kept as plain numbers. */
function createTarget({ isPlayer = false, isTitled = false, maxHealth = 100 } = {}) {
    const stacks: Record<string, number> = {};
    const strikes: number[] = [];
    const radii: number[] = [];
    /** Of whoever deals the next hit, and how much of it reaches. */
    const hitter = { share: 1, attack: 0, spell: 0, buildUp: 1, composure: 0 };
    let health = maxHealth;
    let worn = 0;
    const stacksOf = (buff: string) => stacks[buff] ?? 0;
    const give = (buff: string, more = 1) => {
        stacks[buff] = stacksOf(buff) + more;
    };
    const take = (buff: string, less = Infinity) => {
        stacks[buff] = Math.max(0, stacksOf(buff) - less);
    };
    const ailment: AilmentContext = {
        target: {} as AilmentContext['target'],
        maxHealth,
        isPlayer,
        isTitled,
        get share() {
            return hitter.share;
        },
        get buildUp() {
            return hitter.buildUp;
        },
        composureAgainst: () => hitter.composure,
        power: (power: Power) => (power === 'thorns' ? 0 : hitter[power]),
        stacksOf,
        give,
        take,
        strike(radius, amount) {
            radii.push(radius);
            strikes.push(amount);
        },
    };
    const buff = (): BuffContext => ({
        self: { health } as BuffContext['self'],
        healthLeft: health / maxHealth,
        maxHealth,
        isPlayer,
        step: 0.25,
        stacksOf,
        give,
        take,
        heal() {},
        wear(amount) {
            worn += amount;
            health -= amount;
        },
    });
    return { ailment, buff, stacksOf, strikes, radii, hitter, worn: () => worn };
}

describe('cold', () => {
    it('freezes monsters once it builds up, and not again until they thaw', () => {
        const { ailment, stacksOf } = createTarget();
        for (let i = 0; i < 10 && stacksOf('frozen') === 0; i++) chill(ailment, 10);
        expect(stacksOf('frozen')).toBe(1);
        expect(stacksOf('chilled')).toBe(0);
        chill(ailment, 50);
        expect(stacksOf('chilled')).toBe(0);
    });

    it('only slows players, however cold they get', () => {
        const { ailment, stacksOf } = createTarget({ isPlayer: true });
        for (let i = 0; i < 20; i++) chill(ailment, 30);
        expect(stacksOf('frozen')).toBe(0);
        expect(stacksOf('chilled')).toBeGreaterThan(0);
        expect(stacksOf('chilled')).toBeLessThan(100);
    });

    it('lets bosses thaw for longer', () => {
        const boss = createTarget({ isTitled: true });
        for (let i = 0; i < 10; i++) chill(boss.ailment, 30);
        expect(boss.stacksOf('thawingSlowly')).toBe(1);
    });

    it('takes more to freeze someone who was frozen a moment ago', () => {
        const countHits = (composure: number) => {
            const { ailment, stacksOf, hitter } = createTarget();
            hitter.composure = composure;
            let hits = 0;
            for (; stacksOf('frozen') === 0; hits++) chill(ailment, 4);
            return hits;
        };
        expect(countHits(1)).toBe(countHits(0) * 2);
    });
});

describe('kinetic', () => {
    it('dazes, and tears open wounds that are already there', () => {
        const { ailment, stacksOf } = createTarget();
        stagger(ailment, 10);
        expect(stacksOf('wounded')).toBe(0);
        openWounds(ailment, 1);
        const before = stacksOf('wounded');
        for (let i = 0; i < 10 && stacksOf('dazed') === 0; i++) stagger(ailment, 10);
        expect(stacksOf('wounded')).toBeGreaterThan(before);
        expect(stacksOf('dazed')).toBe(1);
    });
});

describe('static', () => {
    // 10 + 2 × 15 attack damage = 40 a hit, so it fills with the third.
    const numbers: StaticNumbers = {
        charge: { base: 10, attack: 2 },
        shockedRate: 2,
        titledRate: 0.5,
        strike: { spell: 3, radius: 2, radiusPerPower: 0.1, maxRadius: 4 },
        fresh: 3,
        drain: 40,
        shockSeconds: 4,
    };
    const { charge, buffs } = defineStatic(numbers);

    it('shocks when it first fills, without striking', () => {
        const { ailment, stacksOf, strikes, hitter } = createTarget();
        Object.assign(hitter, { attack: 15, spell: 10 });
        charge(ailment);
        charge(ailment);
        expect(stacksOf('staticBuildUp')).toBe(80);
        expect(stacksOf('shocked')).toBe(0);
        charge(ailment);
        expect(stacksOf('shocked')).toBe(1);
        expect(stacksOf('staticBuildUp')).toBe(0);
        expect(strikes).toEqual([]);
    });

    it('fills twice as fast while shocked, and strikes with the spell power of whoever fills it', () => {
        const { ailment, stacksOf, strikes, radii, hitter } = createTarget();
        ailment.give('shocked');
        Object.assign(hitter, { attack: 15, spell: 0 });
        charge(ailment);
        expect(stacksOf('staticBuildUp')).toBe(80);
        // Someone else completes it, with their own attack and spell power.
        Object.assign(hitter, { attack: 5, spell: 10 });
        charge(ailment);
        expect(strikes).toEqual([30]);
        expect(radii).toEqual([3]);
        expect(stacksOf('staticBuildUp')).toBe(0);
        expect(stacksOf('shocked')).toBe(2);
    });

    it('reaches no further than its limit, however much spell power', () => {
        const { ailment, radii, hitter } = createTarget();
        ailment.give('shocked');
        ailment.give('staticBuildUp', 99);
        Object.assign(hitter, { spell: 500 });
        charge(ailment);
        expect(radii).toEqual([4]);
    });

    it('builds up half as fast on bosses, and only by the part of a hit that reached them', () => {
        const boss = createTarget({ isTitled: true });
        Object.assign(boss.hitter, { attack: 15 });
        charge(boss.ailment);
        expect(boss.stacksOf('staticBuildUp')).toBe(20);
        const resisted = createTarget();
        Object.assign(resisted.hitter, { attack: 15, share: 0.25 });
        charge(resisted.ailment);
        expect(resisted.stacksOf('staticBuildUp')).toBe(10);
    });

    it('builds up by the buildup of whoever deals the hit', () => {
        const { ailment, stacksOf, hitter } = createTarget();
        Object.assign(hitter, { attack: 15, buildUp: 1.3 });
        charge(ailment);
        expect(stacksOf('staticBuildUp')).toBe(52);
    });

    it('fades only once static hits have stopped for a while', () => {
        const { ailment, buff, stacksOf } = createTarget();
        charge(ailment);
        expect(stacksOf('staticFresh')).toBe(1);
        buffs.staticBuildUp.update!(buff());
        expect(stacksOf('staticBuildUp')).toBe(10);
        ailment.take('staticFresh');
        // 40 a second, four times a second.
        buffs.staticBuildUp.update!(buff());
        expect(stacksOf('staticBuildUp')).toBe(0);
        expect(buffs.staticBuildUp.seconds).toBe(3 + 100 / 40);
    });

    it('is shed by a dodge, but Shocked is not', () => {
        expect(buffs.staticBuildUp.shedByEvading).toBe(true);
        expect(buffs.shocked.shedByEvading).toBeFalsy();
        expect(buffs.shocked.stuns).toBeFalsy();
    });
});

describe('poison', () => {
    it('is cleared over time', () => {
        const { ailment, buff, stacksOf } = createTarget();
        ailment.give('poisoned', 50);
        poisoned.update!(buff());
        expect(stacksOf('poisoned')).toBeLessThan(50);
        expect(stacksOf('weakened')).toBeGreaterThan(0);
    });

    it('kills monsters as soon as it matches their health, but never players', () => {
        const monster = createTarget();
        monster.ailment.give('poisoned', 1e4);
        poisoned.update!(monster.buff());
        expect(monster.worn()).toBe(100);
        const player = createTarget({ isPlayer: true });
        player.ailment.give('poisoned', 1e4);
        poisoned.update!(player.buff());
        expect(player.worn()).toBe(0);
        expect(player.stacksOf('weakened')).toBeLessThan(100);
    });
});

describe('buildup of whoever deals the hit', () => {
    it('makes every status build up that much faster', () => {
        const plain = createTarget();
        const built = createTarget();
        built.hitter.buildUp = 1.5;
        for (const { ailment } of [plain, built]) {
            burn(ailment, 10);
            chill(ailment, 10);
            openWounds(ailment, 10);
            poison(ailment, 10);
            stagger(ailment, 10);
        }
        for (const buff of ['burning', 'chilled', 'wounded', 'poisoned', 'staggering'])
            expect(built.stacksOf(buff), buff).toBe(Math.round(plain.stacksOf(buff) * 1.5));
    });
});
