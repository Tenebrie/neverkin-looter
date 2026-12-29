import { describe, expect, it } from 'vitest';
import type { AilmentContext, BuffContext, BuffDef, BuildUpOutcome, Power } from '../sim/api.ts';
import type { StaticNumbers } from './ailments.ts';
import {
    ailmentBuffs,
    burn,
    chill,
    defineStarstruck,
    defineStatic,
    openWounds,
    poison,
    poisoned,
    stagger,
} from './ailments.ts';

/** Someone to be hit, with buffs kept as plain numbers. */
function createTarget({ isPlayer = false, isTitled = false, maxHealth = 100 } = {}) {
    const stacks: Record<string, number> = {};
    const strikes: number[] = [];
    const gathered: Record<string, Record<string, number>> = {};
    /** What every status that broke out takes in all. */
    const harms: Record<string, number[]> = {};
    const radii: number[] = [];
    /** Of whoever deals the next hit, and how strong it is. */
    const hitter = {
        strength: 1,
        attack: 0,
        spell: 0,
        buildUp: 1,
        statusPower: 1,
        target: 1,
        nearby: 1,
    };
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
        get strength() {
            return hitter.strength;
        },
        get buildUp() {
            return hitter.buildUp;
        },
        get statusPower() {
            return hitter.statusPower;
        },
        get strikePower() {
            return hitter;
        },
        // As in `fillBuildUp`, which `sharedBuildUp.test.ts` tests.
        fill<Outcome extends BuildUpOutcome>(buff: string, amount: number, full: Outcome) {
            const part = Math.min(100 - stacksOf(buff), Math.max(1, Math.round(amount)));
            const all = (gathered[buff] ??= {});
            for (const [name, whole] of Object.entries(full))
                all[name] = (all[name] ?? 0) + (whole * part) / 100;
            give(buff, part);
            if (stacksOf(buff) < 100) return undefined;
            take(buff);
            delete gathered[buff];
            return all as Outcome;
        },
        harm(buff, amount) {
            give(buff);
            (harms[buff] ??= []).push(amount);
        },
        // As without any composure, see `composure.test.ts` for the rest.
        buildUpTo(buff, amount) {
            const { builtUpBy = '', sparesPlayers } = ailmentBuffs[buff as 'frozen' | 'dazed'];
            if (stacksOf(buff) > 0) return;
            give(builtUpBy, Math.round(amount));
            if (stacksOf(builtUpBy) < 100 || (isPlayer && sparesPlayers)) return;
            take(builtUpBy);
            give(buff);
        },
        power: (power: Power) => (power === 'thorns' ? 0 : hitter[power]),
        stacksOf,
        give,
        take,
        strike(radius, amount) {
            radii.push(radius);
            strikes.push(amount.target);
        },
    };
    const self = () => ({ health }) as BuffContext['self'];
    /** A quarter of a second passes for them. */
    const pulse = ({ react }: BuffDef) =>
        react?.pulse?.(
            {
                ...{ self: self(), isPlayer, stacks: stacksOf('poisoned') },
                stacksOf: (_, buff) => stacksOf(buff),
                give: (_, buff, more) => give(buff, more),
                take: (_, buff, less) => take(buff, less),
                wear(_, amount) {
                    worn += amount;
                    health -= amount;
                },
            } as BuffContext,
            0.25,
        );
    return { ailment, pulse, stacksOf, strikes, radii, harms, hitter, worn: () => worn };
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

    it('freezes tough monsters by how hard the hits are, and weak ones by the health they take', () => {
        const countHits = (maxHealth: number, amount: number) => {
            const { ailment, stacksOf } = createTarget({ maxHealth });
            let hits = 0;
            for (; stacksOf('frozen') === 0 && hits < 1000; hits++) chill(ailment, amount);
            return hits;
        };
        // Far more health than these hits could ever take.
        expect(countHits(1e6, 10)).toBeLessThan(10);
        // Before half of it is gone.
        expect(countHits(1000, 100)).toBeLessThan(5);
    });

    it('dazes players only once kinetic hits took two thirds of their health', () => {
        const { ailment, stacksOf } = createTarget({ isPlayer: true });
        for (let hit = 0; hit < 3; hit++) stagger(ailment, 20);
        expect(stacksOf('dazed')).toBe(0);
        stagger(ailment, 7);
        expect(stacksOf('dazed')).toBe(1);
    });

    it('only slows players, however cold they get', () => {
        const { ailment, stacksOf } = createTarget({ isPlayer: true });
        for (let i = 0; i < 20; i++) chill(ailment, 30);
        expect(stacksOf('frozen')).toBe(0);
        expect(stacksOf('chilled')).toBeGreaterThan(0);
        expect(stacksOf('chilled')).toBeLessThan(100);
    });
});

describe('kinetic', () => {
    it('dazes, and cuts only those who bleed already', () => {
        const { ailment, stacksOf } = createTarget();
        for (let i = 0; i < 10 && stacksOf('dazed') === 0; i++) stagger(ailment, 10);
        expect(stacksOf('dazed')).toBe(1);
        expect(stacksOf('cuts')).toBe(0);
        ailment.give('wounded');
        stagger(ailment, 10);
        expect(stacksOf('cuts')).toBeGreaterThan(0);
    });
});

describe('what harms', () => {
    const kinds = [
        { leave: openWounds, buildUp: 'cuts', status: 'wounded' },
        { leave: burn, buildUp: 'heat', status: 'burning' },
        { leave: poison, buildUp: 'toxin', status: 'poisoned' },
    ];

    it.each(kinds)('takes several hits to break out as $status', ({ leave, buildUp, status }) => {
        const { ailment, stacksOf } = createTarget();
        for (let i = 0; i < 4; i++) leave(ailment, 10);
        expect(stacksOf(buildUp)).toBeGreaterThan(0);
        expect(stacksOf(status)).toBe(0);
        for (let i = 0; i < 6; i++) leave(ailment, 10);
        expect(stacksOf(status)).toBeGreaterThan(0);
    });

    it('is as strong as the hits that filled it, and comes on top of what is there', () => {
        const { ailment, harms } = createTarget();
        for (let i = 0; i < 7; i++) burn(ailment, 10);
        for (let i = 0; i < 7; i++) burn(ailment, 30);
        const [weak = 0, strong = 0] = harms['burning'] ?? [];
        expect(weak).toBeGreaterThan(0);
        expect(strong).toBeCloseTo(weak * 3);
    });

    it('comes to the same for the same damage, in many small hits or a few hard ones', () => {
        const [quick, heavy] = [createTarget(), createTarget()];
        const hit = ({ ailment, hitter }: ReturnType<typeof createTarget>, strength: number) => {
            hitter.strength = strength;
            burn(ailment, 10 * strength);
        };
        for (let i = 0; i < 40; i++) hit(quick, 1 / 3);
        for (let i = 0; i < 4; i++) hit(heavy, 10 / 3);
        for (const { harms } of [quick, heavy]) {
            const burns = harms['burning'] ?? [];
            expect(burns).toHaveLength(2);
            for (const one of burns) expect(one).toBeCloseTo(20);
        }
    });

    it('builds up less by a hit that is only partly of its type', () => {
        const [whole, part] = [createTarget(), createTarget()];
        part.hitter.strength = 0.4;
        for (const { ailment } of [whole, part]) burn(ailment, 10);
        expect(part.stacksOf('heat')).toBeCloseTo(whole.stacksOf('heat') * 0.4, 0);
    });
});

describe('static', () => {
    // 10 + 2 × 15 attack damage = 40 a hit, so it fills with the third.
    const numbers: StaticNumbers = {
        charge: { base: 10, attack: 2 },
        titledRate: 0.5,
        strike: { spell: 3, jumps: 0.5, radius: 2, radiusPerPower: 0.1, maxRadius: 4 },
        zap: 0.5,
        fresh: 3,
        drain: 40,
        shockSeconds: 4,
    };
    const { charge, buffs } = defineStatic(numbers);

    it('shocks when it first fills, with half a strike', () => {
        const { ailment, stacksOf, strikes, hitter } = createTarget();
        Object.assign(hitter, { attack: 15, spell: 10 });
        charge(ailment);
        charge(ailment);
        expect(stacksOf('staticBuildUp')).toBe(80);
        expect(stacksOf('shocked')).toBe(0);
        charge(ailment);
        expect(stacksOf('shocked')).toBe(1);
        expect(stacksOf('staticBuildUp')).toBe(0);
        expect(strikes).toEqual([15]);
    });

    it('strikes with the spell power of all who filled it, each by their part', () => {
        const { ailment, stacksOf, strikes, radii, hitter } = createTarget();
        ailment.give('shocked');
        Object.assign(hitter, { attack: 15, spell: 0 });
        charge(ailment);
        charge(ailment);
        expect(stacksOf('staticBuildUp')).toBe(80);
        // Someone else completes it, and fills only a fifth of it.
        Object.assign(hitter, { attack: 5, spell: 10 });
        charge(ailment);
        expect(strikes).toEqual([6]);
        expect(radii).toEqual([2.2]);
        expect(stacksOf('staticBuildUp')).toBe(0);
        // Given at first, and again by every hit.
        expect(stacksOf('shocked')).toBe(4);
    });

    it('reaches no further than its limit, however much spell power', () => {
        const { ailment, radii, hitter } = createTarget();
        ailment.give('shocked');
        Object.assign(hitter, { attack: 50, spell: 500 });
        charge(ailment);
        expect(radii).toEqual([4]);
    });

    it('builds up half as fast on bosses, and only by what a hit deals', () => {
        const boss = createTarget({ isTitled: true });
        Object.assign(boss.hitter, { attack: 15 });
        charge(boss.ailment);
        expect(boss.stacksOf('staticBuildUp')).toBe(20);
        const resisted = createTarget();
        Object.assign(resisted.hitter, { attack: 15, strength: 0.25 });
        charge(resisted.ailment);
        expect(resisted.stacksOf('staticBuildUp')).toBe(10);
    });

    it('builds up by the buildup of whoever deals the hit', () => {
        const { ailment, stacksOf, hitter } = createTarget();
        Object.assign(hitter, { attack: 15, buildUp: 1.3 });
        charge(ailment);
        expect(stacksOf('staticBuildUp')).toBe(52);
    });

    it('drains only once static hits have stopped for a while', () => {
        expect(buffs.staticBuildUp).toMatchObject({ seconds: 3, drains: 40 });
    });

    it('keeps whoever is shocked shocked for as long as static hits come', () => {
        const { ailment, stacksOf, strikes } = createTarget();
        charge(ailment);
        expect(stacksOf('shocked')).toBe(0);
        ailment.give('shocked');
        // Given again, which starts its time over, although nothing strikes yet.
        charge(ailment);
        expect(stacksOf('shocked')).toBe(2);
        expect(strikes).toEqual([]);
    });

    it('is shed by a dodge, but Shocked is not', () => {
        expect(buffs.staticBuildUp.shedByDodging).toBe(true);
        expect(buffs.shocked.shedByDodging).toBeFalsy();
        expect(buffs.shocked.stuns).toBeFalsy();
    });
});

describe('poison', () => {
    it('is cleared by the same share, however large its victim is', () => {
        const left = [100, 1e6].map((maxHealth) => {
            const { ailment, pulse, stacksOf } = createTarget({ maxHealth });
            ailment.give('poisoned', 1000);
            pulse(poisoned);
            return stacksOf('poisoned');
        });
        expect(left[0]).toBe(left[1]);
        expect(left[0]).toBeLessThan(1000);
    });

    it('is cleared over time', () => {
        const { ailment, pulse, stacksOf } = createTarget();
        ailment.give('poisoned', 50);
        pulse(poisoned);
        expect(stacksOf('poisoned')).toBeLessThan(50);
        expect(stacksOf('weakened')).toBeGreaterThan(0);
    });

    it('kills monsters as soon as it matches their health, but never players', () => {
        const monster = createTarget();
        monster.ailment.give('poisoned', 1e4);
        monster.pulse(poisoned);
        expect(monster.worn()).toBe(100);
        // Whoever survives it all the same, as the target dummy, isn't killed again and again.
        expect(monster.stacksOf('poisoned')).toBe(0);
        const player = createTarget({ isPlayer: true });
        player.ailment.give('poisoned', 1e4);
        player.pulse(poisoned);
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
        for (const buff of ['heat', 'chilled', 'cuts', 'toxin', 'staggering'])
            expect(
                Math.abs(built.stacksOf(buff) - plain.stacksOf(buff) * 1.5),
                buff,
            ).toBeLessThanOrEqual(1);
    });
});

describe('starstruck', () => {
    const numbers = { fills: 40, titledRate: 0.5, seconds: 5, within: 15 };
    const { starstrike, buffs } = defineStarstruck(numbers);

    it('comes once enough astral hits have filled the buildup, and again while it lasts', () => {
        const { ailment, stacksOf } = createTarget();
        starstrike(ailment);
        starstrike(ailment);
        expect(stacksOf('starstruckBuildUp')).toBe(80);
        expect(stacksOf('starstruck')).toBe(0);
        starstrike(ailment);
        expect(stacksOf('starstruck')).toBe(1);
        for (let i = 0; i < 3; i++) starstrike(ailment);
        expect(stacksOf('starstruck')).toBe(2);
    });

    it('fills by how hard a hit is and by buildup, and half as fast on bosses', () => {
        const fill = (hitter: object, isTitled = false) => {
            const target = createTarget({ isTitled });
            Object.assign(target.hitter, hitter);
            starstrike(target.ailment);
            return target.stacksOf('starstruckBuildUp');
        };
        expect(fill({})).toBe(40);
        expect(fill({ strength: 0.5 })).toBe(20);
        expect(fill({ buildUp: 1.5 })).toBe(60);
        expect(fill({}, true)).toBe(20);
    });

    it('never comes to players', () => {
        const { ailment, stacksOf } = createTarget({ isPlayer: true });
        for (let i = 0; i < 5; i++) starstrike(ailment);
        expect(stacksOf('starstruckBuildUp') + stacksOf('starstruck')).toBe(0);
    });

    it('lasts longer by the duration of those who filled it, and shares hits as far as it says', () => {
        const { ailment, hitter } = createTarget();
        const lasted: (number | undefined)[] = [];
        const give = ailment.give.bind(ailment);
        ailment.give = (buff, stacks, lasts) => {
            lasted.push(lasts);
            give(buff, stacks);
        };
        Object.assign(hitter, { statusPower: 1.5, strength: 1.25 });
        starstrike(ailment);
        Object.assign(hitter, { statusPower: 1 });
        starstrike(ailment);
        expect(lasted).toEqual([1.25]);
        expect(buffs.starstruck).toMatchObject({ seconds: 5, sharesHits: { within: 15 } });
        expect(buffs.starstruck.stuns).toBeFalsy();
    });
});
