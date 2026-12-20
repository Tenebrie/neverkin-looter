import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '../sim/config.ts';
import type { ActorView } from './render/renderer.ts';
import { createFixedStep, interpolate } from './timing.ts';

const countTicks = (framesPerSecond: number) => {
    let ticks = 0;
    const advance = createFixedStep(() => ticks++);
    for (let i = 0; i < framesPerSecond * 2; i++) advance(1 / framesPerSecond);
    return ticks;
};

describe('fixed step', () => {
    it.each([30, 60, 120, 144])('ticks at the simulation rate at %i fps', (framesPerSecond) => {
        expect(Math.abs(countTicks(framesPerSecond) - TICK_RATE * 2)).toBeLessThanOrEqual(1);
    });

    it('does not catch up on a long pause', () => {
        let ticks = 0;
        createFixedStep(() => ticks++)(60);
        expect(ticks).toBeLessThan(TICK_RATE);
    });
});

describe('interpolate', () => {
    const view = (x: number, facing: number): ActorView => ({
        id: 1,
        kind: 'any',
        model: { name: 'capsule', color: 0, height: 1 },
        position: { x, y: 0 },
        facing,
    });

    it('blends positions', () => {
        expect(interpolate([view(0, 0)], [view(10, 0)], 0.25)[0]?.position.x).toBeCloseTo(2.5);
    });

    it('turns the short way round', () => {
        const facing = interpolate([view(0, 3)], [view(0, -3)], 0.5)[0]?.facing ?? 0;
        expect(Math.cos(facing)).toBeCloseTo(-1);
    });

    it('shows new actors where they are', () => {
        expect(interpolate([], [view(5, 1)], 0.5)).toEqual([view(5, 1)]);
    });
});
