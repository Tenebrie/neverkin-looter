import { describe, expect, it } from 'vitest';
import { getLightShape } from './dropModels.ts';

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
