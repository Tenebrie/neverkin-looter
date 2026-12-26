import { describe, expect, it } from 'vitest';
import type { BarView } from './actorBars.ts';
import { hasBar } from './actorBars.ts';
import { getLightShape } from './dropModels.ts';

const view = (part: Partial<BarView>): BarView => ({
    x: 0,
    height: 2,
    z: 0,
    scale: 1,
    color: 0xffffff,
    health: 1,
    ...part,
});

describe('bars above actors', () => {
    it('show only where there is something to tell', () => {
        expect(hasBar(view({}))).toBe(false);
        expect(hasBar(view({ barrier: 1 }))).toBe(false);
        expect(hasBar(view({ health: 0.5 }))).toBe(true);
        expect(hasBar(view({ healthGhost: 0.9 }))).toBe(true);
        expect(hasBar(view({ barrier: 0.4 }))).toBe(true);
        expect(hasBar(view({ meter: { value: 0.2, color: 0 } }))).toBe(true);
        expect(hasBar(view({ claimed: 0 }))).toBe(false);
        // What someone spends only comes along with the others.
        expect(hasBar(view({ resource: { value: 0.5, color: 0 } }))).toBe(false);
        expect(hasBar(view({ claimed: 0.5 }))).toBe(true);
    });

    it('go with the dead', () => {
        expect(hasBar(view({ health: 0, barrier: 0.4 }))).toBe(false);
    });
});

describe('the light over an item', () => {
    it('leaps up as it lands, then settles and stays', () => {
        expect(getLightShape(-0.1).height).toBe(0);
        expect(getLightShape(1).height).toBe(1);
        const [later, muchLater] = [getLightShape(10), getLightShape(600)];
        expect(later.height).toBeLessThan(1);
        expect(later.height).toBeGreaterThan(0.4);
        expect(muchLater).toEqual(later);
    });
});
