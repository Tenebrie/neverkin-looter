import { describe, expect, it } from 'vitest';
import { createHandMotion } from './handLook.ts';
import { createHealthMotion } from './healthLook.ts';
import { createLiquidMotion, THICK, THIN } from './liquidMotion.ts';

/** Of 100. */
const partly = (part: number) => ({ now: part * 100, most: 100 });
const NONE = { now: 0, most: 0 };

const [MOON, TOWER, DEATH] = [0, 1, 2];

const playHand = () => {
    const hand = createHandMotion();
    const show = (units: number[], seconds = 0) => {
        hand.move({ units, amount: units.length, full: 5 }, 0);
        for (let i = 0; i < seconds * 60; i++)
            hand.move({ units, amount: units.length, full: 5 }, 1 / 60);
        const { uItems } = hand.describe() as { uItems: number[] };
        return Array.from({ length: 5 }, (_, i) => {
            const [there = 0, kind = 0, gone = 0, place = 0] = uItems.slice(i * 4, i * 4 + 4);
            return { there, kind, gone, place };
        });
    };
    return { hand, show };
};
/** Those that are held, from left to right. */
const listHeld = (cards: ReturnType<ReturnType<typeof playHand>['show']>) =>
    cards
        .filter(({ there, gone }) => there > 0.5 && gone === 0)
        .sort((a, b) => a.place - b.place)
        .map(({ kind }) => kind);

it('holds cards side by side around the middle, in their order', () => {
    const cards = playHand().show([MOON, TOWER, DEATH], 2);
    expect(listHeld(cards)).toEqual([MOON, TOWER, DEATH]);
    const places = cards.filter(({ there }) => there > 0.5).map(({ place }) => place);
    expect(places.sort((a, b) => a - b).map((place) => Math.round(place * 10) / 10)).toEqual([
        -1, 0, 1,
    ]);
});

it('burns the cards that are spent, and closes the gap', () => {
    const { show } = playHand();
    show([MOON, TOWER, DEATH], 1);
    expect(show([MOON, DEATH]).filter(({ gone }) => gone > 0)).toMatchObject([{ kind: TOWER }]);
    const later = show([MOON, DEATH], 1);
    expect(later.every(({ gone }) => gone === 0)).toBe(true);
    expect(listHeld(later)).toEqual([MOON, DEATH]);
});

it('takes a new hand while the last one still burns', () => {
    const { show } = playHand();
    show([MOON, MOON, MOON, MOON, MOON], 1);
    show([], 0.1);
    expect(listHeld(show([TOWER, DEATH, TOWER, DEATH, TOWER], 1))).toHaveLength(5);
});

it('starts at its level without filling up, and flashes more for a larger loss', () => {
    const lose = (to: number) => {
        const liquid = createLiquidMotion(THIN);
        liquid.move(partly(0.8), 0);
        expect(liquid.level).toBe(0.8);
        expect(liquid.hit).toBe(0);
        liquid.move(partly(to), 0);
        return liquid.hit;
    };
    expect(lose(0.75)).toBeGreaterThan(0.1);
    expect(lose(0.7)).toBeGreaterThan(lose(0.75));
    expect(lose(0.1)).toBe(1);
    // Such as poison wearing it down.
    expect(lose(0.799)).toBe(0);
});

it('never skips in its heartbeat, however long the game has gone on and the level sinks', () => {
    const health = createHealthMotion();
    const step = 1 / 60;
    const beat = () => (health.describe() as { uBeats: number }).uBeats;
    let level = 0.38;
    health.move({ health: partly(level), barrier: NONE, poison: 0 }, 3600);
    for (let frame = 0; frame < 120; frame++) {
        const before = beat();
        level -= 0.002;
        health.move({ health: partly(level), barrier: NONE, poison: 0 }, step);
        expect((beat() - before + 1) % 1).toBeLessThan(2.01 * step);
    }
});

describe('the red flash', () => {
    /** How brightly it flashes when health and barrier, each as what is left and the most, change. */
    const flash = (
        [health, barrier]: [number, number][],
        [healthAfter, barrierAfter]: [number, number][],
    ) => {
        const orb = createHealthMotion();
        const show = ([now = 0, most = 0]: number[] = [], shield: number[] = []) =>
            orb.move(
                {
                    health: { now, most },
                    barrier: { now: shield[0] ?? 0, most: shield[1] ?? 0 },
                    poison: 0,
                },
                0,
            );
        show(health, barrier);
        show(healthAfter, barrierAfter);
        return orb.hit;
    };

    it.each<[string, [number, number][], [number, number][]]>([
        ['an item adds health', [[100, 100]], [[100, 120]]],
        ['an item with health comes off', [[120, 120]], [[100, 100]]],
        ['an item with health comes off someone who is hurt', [[80, 120]], [[80, 100]]],
        [
            'an item with a barrier comes off',
            [
                [100, 100],
                [30, 30],
            ],
            [
                [100, 100],
                [0, 0],
            ],
        ],
        [
            'a worn barrier gets larger',
            [
                [100, 100],
                [20, 30],
            ],
            [
                [100, 100],
                [20, 60],
            ],
        ],
    ])('stays away when %s', (_, before, after) => expect(flash(before, after)).toBe(0));

    it.each<[string, [number, number][], [number, number][]]>([
        ['health', [[100, 100]], [[80, 100]]],
        ['health while the most one can have grows', [[100, 100]], [[80, 120]]],
        [
            'a barrier',
            [
                [100, 100],
                [30, 30],
            ],
            [
                [100, 100],
                [20, 30],
            ],
        ],
    ])('comes for a loss of %s', (_, before, after) =>
        expect(flash(before, after)).toBeGreaterThan(0.3),
    );
});

it('comes to rest however slow the frames are', () => {
    for (const kind of [THIN, THICK])
        for (const seconds of [1 / 240, 1 / 60, 0.1, 0.25]) {
            const liquid = createLiquidMotion(kind);
            liquid.move(partly(1), 0);
            for (let passed = 0; passed < 8; passed += seconds) liquid.move(partly(0.7), seconds);
            expect(Math.abs(liquid.describe().uTilt)).toBeLessThan(0.01);
        }
});

it('sounds no alarm for the dead', () => {
    const health = createHealthMotion();
    const low = (now: number) => {
        health.move({ health: { now, most: 100 }, barrier: NONE, poison: 0 }, 5);
        return health.describe()['uLow'];
    };
    expect(low(10)).toBe(1);
    expect(low(0)).toBe(0);
});
