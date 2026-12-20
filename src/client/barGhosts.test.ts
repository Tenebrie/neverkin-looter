import { expect, it } from 'vitest';
import { TICK_RATE } from '../sim/config.ts';
import { createBarGhosts, BAR_GAINED, BAR_LOST, layerBar } from './barGhosts.ts';

it('ghosts follow at a steady speed, down and up', () => {
    const ghosts = createBarGhosts();
    const at = (health: number, seconds: number) => {
        ghosts.update([{ id: 1, value: health, full: 100 }], seconds * TICK_RATE);
        return ghosts.of(1) ?? -1;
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

it('the more health someone has, the slower their bar drains', () => {
    const ghosts = createBarGhosts();
    const everyone = [30, 100, 800].map((full, id) => ({ id, full }));
    const update = (health: number, time: number) =>
        ghosts.update(
            everyone.map((one) => ({ ...one, value: health })),
            time,
        );
    update(1, 0);
    update(0.1, TICK_RATE / 2);
    const [small = 0, medium = 0, large = 0] = everyone.map(({ id }) => ghosts.of(id) ?? 0);
    expect(small).toBeLessThan(medium);
    expect(medium).toBeLessThan(large);
    expect(large).toBeLessThan(1);
});

it('what is changing shows behind what is left', () => {
    expect(layerBar(0.4, 0.7)).toEqual({ solid: 0.4, changing: 0.7, color: BAR_LOST });
    expect(layerBar(0.7, 0.4)).toEqual({ solid: 0.4, changing: 0.7, color: BAR_GAINED });
});
