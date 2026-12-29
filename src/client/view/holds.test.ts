import { afterEach, describe, expect, it } from 'vitest';
import type { Content } from '../../sim/content.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';
import { tuning } from '../tuning.ts';
import { createHolds } from './holds.ts';
import type { Strike } from './strikes.ts';

const body = { radius: 0.5, moveSpeed: 4, acceleration: 1000, maxHealth: 100, skills: [] };
const content = {
    buffs: {},
    skills: {
        rush: {
            windup: 0,
            recovery: 1,
            carries: { by: 'dash', speed: () => 12, steering: 'none' },
        },
    },
    actors: {
        rat: { ...body, team: 'monsters' },
        brute: { ...body, team: 'monsters', heavy: true },
        diva: { ...body, team: 'monsters', title: 'The Diva' },
    },
} as unknown as Content;

const HOLDS = 0.1;
const strikeOf = (more: Partial<Strike> = {}): Strike => ({
    ...{ source: 9, target: 1, kind: 'heavy', heading: 0, holds: HOLDS, drags: HOLDS },
    ...{ share: 1, isDeadly: false, ...more },
});
const { hypot } = Math;

/** Follows someone for so many frames, who goes where `move` says, and is struck in some of them. */
function follow({
    kind = 'rat',
    frames = 90,
    each = 1,
    move = () => ({ x: 0, y: 0 }),
    strikes = { 0: strikeOf() },
    action,
}: {
    kind?: string;
    frames?: number;
    /** Ticks from one frame to the next. */
    each?: number;
    move?: (time: number) => Vec2;
    strikes?: Record<number, Strike>;
    action?: Actor['action'];
}) {
    const holds = createHolds(content);
    return Array.from({ length: frames }, (_, frame) => {
        const time = 100 + frame * each;
        const there = move(frame * each);
        const actor = { ...{ id: 1, kind, buffs: {}, health: 100 }, position: there } as Actor;
        if (action) actor.action = action;
        const strike = strikes[frame];
        if (strike) holds.strike(strike, actor, time);
        const place = holds.place(actor, there, time);
        return {
            there,
            place,
            ...holds.viewOf(1, time),
            away: hypot(place.x - there.x, place.y - there.y),
        };
    });
}
/** Knocked away by 0.7 m in twelve ticks. */
const knocked = (time: number) => ({ x: 0.7 * (1 - (1 - Math.min(1, time / 12)) ** 2), y: 0 });
const walking = (time: number) => ({ x: time / 15, y: 0 });

afterEach(() => tuning.reset());

describe('a body that is held', () => {
    it.each([
        ['stands', () => ({ x: 0, y: 0 })],
        ['is knocked away', knocked],
        ['walks on', walking],
    ])(
        'stays where it was hit and then ends exactly where the simulation has it, if it %s',
        (_, move) => {
            for (const each of [1, 0.4, 2.5]) {
                const seen = follow({ move, each, frames: Math.ceil(90 / each) });
                for (const { place } of seen.slice(0, Math.ceil(5.9 / each)))
                    expect(place.x).toBeCloseTo(0, 6);
                expect(seen.at(-1)?.place).toEqual(seen.at(-1)?.there);
                // It is through soon after it was let go, and nothing of it is left.
                expect(seen[Math.ceil(20 / each)]?.away).toBeLessThan(0.02);
                expect(seen.at(-1)).toMatchObject({ away: 0 });
                expect(seen.at(-1)?.fold).toBeUndefined();
            }
        },
    );

    it('is let go smoothly, and neither comes back nor goes too far', () => {
        const ways = follow({ move: knocked }).map(({ place }) => place.x);
        const steps = ways.slice(1).map((now, index) => now - (ways[index] ?? 0));
        expect(Math.min(...steps)).toBeGreaterThanOrEqual(-1e-6);
        expect(Math.max(...steps)).toBeLessThan(0.25);
        expect(Math.max(...ways)).toBeLessThan(0.705);
    });

    it('trembles most at first, and is still by the time that it is let go', () => {
        const trembles = follow({ each: 0.25 }).map(({ tremble }) => Math.abs(tremble?.x ?? 0));
        const mostOf = (from: number, to: number) => Math.max(...trembles.slice(from * 4, to * 4));
        expect(mostOf(0, 2)).toBeGreaterThan(0.02);
        expect(mostOf(2, 4)).toBeLessThan(mostOf(0, 2));
        expect(mostOf(4, 6)).toBeLessThan(mostOf(2, 4));
        expect(mostOf(6, 20)).toBe(0);
    });

    it('bends away from the blow and rises again', () => {
        const folds = follow({ strikes: { 0: strikeOf({ heading: Math.PI / 2 }) } }).map(
            ({ fold }) => fold?.y ?? 0,
        );
        expect(folds[5]).toBeGreaterThan(0.8);
        expect(folds[40]).toBeLessThan(0.1);
    });

    it('is not held for good by many quick hits, nor carried far from its place', () => {
        for (const every of [1, 2, 4, 7]) {
            const strikes = Object.fromEntries(
                Array.from({ length: 300 }, (_, frame) => [frame, strikeOf()] as const).filter(
                    ([frame]) => frame % every === 0,
                ),
            );
            const seen = follow({ strikes, move: walking, frames: 400 });
            const held = seen.slice(0, 300).filter(({ isStill }) => isStill).length;
            expect(held / 300, `every ${every}`).toBeLessThan(0.35);
            expect(Math.max(...seen.map(({ away }) => away))).toBeLessThanOrEqual(1.001);
            expect(seen.at(-1)?.away).toBe(0);
        }
    });

    it('is held no longer by two hits at once than by one', () => {
        const holds = createHolds(content);
        const rat = { ...{ id: 1, kind: 'rat', buffs: {} }, position: { x: 0, y: 0 } } as Actor;
        const alone = holds.strike(strikeOf(), rat, 100);
        expect(holds.strike(strikeOf(), rat, 100)).toBe(alone);
        // A lighter one meanwhile doesn't let go of it.
        expect(holds.strike(strikeOf({ holds: 0.02 }), rat, 101)).toBe(alone);
    });

    it('that should have died but lives is let go as well', () => {
        const seen = follow({ strikes: { 0: strikeOf({ isDeadly: true }) }, move: walking });
        const until = seen.findIndex(({ isStill }) => !isStill);
        expect(until).toBeGreaterThan(6);
        expect(until).toBeLessThan(20);
        expect(seen.at(-1)?.away).toBe(0);
    });

    it('is where it was put, if that is somewhere else', () => {
        const seen = follow({ move: (time) => ({ x: time < 3 ? 0 : 20, y: 0 }) });
        expect(seen[2]?.place.x).toBe(0);
        expect(seen[3]?.place.x).toBe(20);
    });
});

describe('whom nothing can hold', () => {
    it('trembles without folding or stopping, if it is a boss', () => {
        const seen = follow({ kind: 'diva', move: walking });
        for (const { away, fold, isStill } of seen) {
            expect(away).toBe(0);
            expect(fold).toBeUndefined();
            expect(isStill ?? false).toBe(false);
        }
        expect(Math.abs(seen[0]?.tremble?.x ?? 0)).toBeGreaterThan(0.02);
    });

    it('stays on its way while it dashes', () => {
        const action = { skill: 'rush', elapsed: 5, executed: true, aim: { x: 9, y: 0 } };
        for (const { away } of follow({ move: walking, action })) expect(away).toBe(0);
    });

    it('folds less if it is heavy', () => {
        const mostOf = (kind: string) =>
            Math.max(...follow({ kind }).map(({ fold }) => fold?.x ?? 0));
        expect(mostOf('brute')).toBeLessThan(mostOf('rat') * 0.6);
        expect(mostOf('brute')).toBeGreaterThan(0);
    });
});
