import { expect, it } from 'vitest';
import { TICK_RATE } from '../sim/config.ts';
import { createHealthTrails, HEALTH_GAINED, HEALTH_LOST, layerHealth } from './healthTrails.ts';

it('health trails follow at a steady speed, down and up', () => {
    const trails = createHealthTrails();
    const at = (health: number, seconds: number) => {
        trails.update([{ id: 1, health }], seconds * TICK_RATE);
        return trails.of(1) ?? -1;
    };
    expect(at(1, 0)).toBe(1);
    const first = at(0.2, 0.5);
    const second = at(0.2, 1);
    expect(first).toBeLessThan(1);
    expect(first - second).toBeCloseTo(1 - first);
    expect(at(0.2, 10)).toBe(0.2);

    const healing = at(1, 10.5);
    expect(healing).toBeGreaterThan(0.2);
    expect(healing).toBeLessThan(1);
    expect(at(1, 20)).toBe(1);

    expect(at(0, 20.1)).toBe(0);
    expect(at(1, 20.2)).toBe(1);
});

it('what is changing shows behind what is left', () => {
    expect(layerHealth(0.4, 0.7)).toEqual({ solid: 0.4, changing: 0.7, color: HEALTH_LOST });
    expect(layerHealth(0.7, 0.4)).toEqual({ solid: 0.4, changing: 0.7, color: HEALTH_GAINED });
});
