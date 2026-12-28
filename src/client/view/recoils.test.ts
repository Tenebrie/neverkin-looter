import { afterEach, describe, expect, it } from 'vitest';
import type { Content } from '../../sim/content.ts';
import type { Actor } from '../../sim/world.ts';
import { tuning } from '../tuning.ts';
import { dragBlade } from './bladeDrag.ts';
import { createRecoils, push, settle } from './recoils.ts';

const FAR = 0.3;
const SECONDS = 0.3;
const pushOnce = () => push(undefined, 0, { far: FAR, seconds: SECONDS });

describe('a push', () => {
    it('gets as far as it says, soon, and is back in time', () => {
        const ways = Array.from({ length: 60 }, (_, at) => settle(pushOnce(), at / 120).at.x);
        const most = Math.max(...ways);
        expect(most).toBeCloseTo(FAR, 2);
        expect(ways.indexOf(most) / 120).toBeLessThan(SECONDS / 3);
        expect(settle(pushOnce(), SECONDS).at.x).toBeLessThan(FAR * 0.15);
        // It never swings past where it stood.
        expect(Math.min(...ways)).toBeGreaterThanOrEqual(0);
    });

    it('is the same whatever the frame rate', () => {
        let slow = pushOnce();
        let fast = pushOnce();
        for (let frame = 0; frame < 6; frame++) slow = settle(slow, 1 / 30);
        for (let frame = 0; frame < 48; frame++) fast = settle(fast, 1 / 240);
        expect(slow.at.x).toBeCloseTo(fast.at.x, 6);
    });

    it('goes little further for many hits at once, or one after the other', () => {
        const getMost = (every: number) => {
            let one = pushOnce();
            let most = 0;
            for (let frame = 0; frame < 120; frame++) {
                if (every > 0 && frame % every === 0)
                    one = push(one, 0, { far: FAR, seconds: SECONDS });
                one = settle(one, 1 / 120);
                most = Math.max(most, one.at.x);
            }
            return most;
        };
        expect(getMost(1)).toBeLessThan(FAR * 2);
        expect(getMost(12)).toBeLessThan(FAR * 2);
    });
});

describe('a body that is hit', () => {
    afterEach(() => tuning.reset());
    const body = { radius: 0.5, moveSpeed: 1, acceleration: 1, maxHealth: 10, skills: [] };
    const content = {
        skills: {},
        buffs: {},
        actors: {
            rat: { ...body, team: 'monsters' },
            brute: { ...body, team: 'monsters', heavy: true },
        },
        classes: { hero: { ...body, team: 'players' } },
    } as unknown as Content;
    const hit = (kind: string, attack: 'light' | 'heavy' = 'light') => {
        const actor = { id: 1, kind, position: { x: 0, y: 0 }, buffs: {} } as unknown as Actor;
        const recoils = createRecoils(content);
        recoils.hit(1, 0, attack, new Map([[1, actor]]), 0);
        return recoils.update(1, 3)?.give.x ?? 0;
    };

    it('gives way to where the hit went, further for a heavy one, and less if it is heavy itself', () => {
        expect(hit('rat')).toBeGreaterThan(0.05);
        expect(hit('rat', 'heavy')).toBeGreaterThan(hit('rat') * 1.5);
        expect(hit('brute')).toBeLessThan(hit('rat') * 0.5);
    });

    it('stays as it is if tuned to nothing', () => {
        tuning.set('hits.light.giveWay', 0);
        expect(hit('rat')).toBe(0);
    });
});

describe('a blade that meets a body', () => {
    const RECOVERY = 0.4;
    const drag = (progress: number, seconds = 0.1) => dragBlade(progress, seconds, RECOVERY);

    it('nearly stands still for as long as it says, and has caught up by the end', () => {
        expect(drag(0.25)).toBeLessThan(0.05);
        expect(drag(1)).toBe(1);
        expect(drag(1, 5)).toBeCloseTo(1);
    });

    it('never goes back, and never jumps', () => {
        const all = Array.from({ length: 401 }, (_, at) => drag(at / 400));
        const steps = all.slice(1).map((now, index) => now - (all[index] ?? 0));
        expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...steps)).toBeLessThan(3 / 400);
    });

    it('is as it was without any of it, or before the hit', () => {
        expect(drag(0.3, 0)).toBe(0.3);
        expect(drag(-0.3)).toBe(-0.3);
    });
});

describe('a body that reels', () => {
    const content = { skills: {}, buffs: {}, actors: {}, classes: {} } as unknown as Content;
    /** How far it hangs out of its pose in every tick, by what we foresaw at 0 and what the server says of it at 12. */
    const follow = (foreseen: number, said: number) => {
        const recoils = createRecoils(content);
        return Array.from({ length: 90 }, (_, time) => {
            if (time === 0) recoils.reel(1, 0, foreseen, time);
            if (time === 12) recoils.arrive(1, said, time);
            const { x, y } = recoils.update(1, time)?.flinch ?? { x: 0, y: 0 };
            return Math.hypot(x, y);
        });
    };

    it('hangs there from when its hit is shown until the server has it recover', () => {
        const ways = follow(0.5, 0.5);
        expect(ways[8]).toBeGreaterThan(0.7);
        expect(Math.min(...ways.slice(8, 30))).toBeGreaterThan(0.7);
        expect(ways[12 + 30 + 3]).toBeLessThan(0.15);
    });

    it('goes by the server if that says otherwise', () => {
        const unforeseen = follow(0, 0.5);
        expect(unforeseen[11]).toBe(0);
        expect(unforeseen[24]).toBeGreaterThan(0.7);
        expect(unforeseen[12 + 30 + 3]).toBeLessThan(0.15);
        const denied = follow(0.5, 0);
        expect(denied[11]).toBeGreaterThan(0.7);
        expect(denied[26]).toBeLessThan(0.15);
    });
});
