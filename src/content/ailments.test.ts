import { describe, expect, it } from 'vitest';
import type { AilmentContext, BuffContext } from '../sim/api.ts';
import { charge, chill, openWounds, poisoned, stagger } from './ailments.ts';

/** Someone to be hit, with buffs kept as plain numbers. */
function createTarget({ isPlayer = false, isTitled = false, maxHealth = 100 } = {}) {
    const stacks: Record<string, number> = {};
    const strikes: number[] = [];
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
        stacksOf,
        give,
        take,
        strike: (_radius, amount) => strikes.push(amount),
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
    return { ailment, buff, stacksOf, strikes, worn: () => worn };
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
        expect(boss.stacksOf('thawing')).toBe(0);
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
    it('strikes once it is full, and starts over', () => {
        const { ailment, stacksOf, strikes } = createTarget();
        for (let i = 0; i < 30 && strikes.length === 0; i++) charge(ailment, 5);
        expect(strikes).toHaveLength(1);
        expect(stacksOf('charged')).toBe(0);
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
