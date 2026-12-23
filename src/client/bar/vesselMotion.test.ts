import { expect, it } from 'vitest';
import { createHandMotion } from './handLook.ts';
import { createHealthMotion } from './healthLook.ts';
import { createLiquidMotion, THIN } from './liquidMotion.ts';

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
        liquid.move(0.8, 0);
        expect(liquid.level).toBe(0.8);
        expect(liquid.hit).toBe(0);
        liquid.move(to, 0);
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
    health.move({ level, barrier: 0, poison: 0 }, 3600);
    for (let frame = 0; frame < 120; frame++) {
        const before = beat();
        level -= 0.002;
        health.move({ level, barrier: 0, poison: 0 }, step);
        expect((beat() - before + 1) % 1).toBeLessThan(2.01 * step);
    }
});
