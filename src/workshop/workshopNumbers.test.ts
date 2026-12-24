import { expect, it } from 'vitest';
import { workshopContent as content } from '../../tests/support/workshopContent.ts';
import { countAffixChances } from './affixChances.ts';
import { measureItem } from './itemMeasures.ts';

it('counts how often each affix rolls, from the level on that it does', () => {
    const early = countAffixChances(content, 'coat', 1, 'rare');
    expect([...early.keys()].sort()).toEqual(['nimble', 'sturdy']);
    // Two families for up to two prefixes, and nothing else to choose.
    expect(early.get('sturdy')).toBe(1);
    const magic = countAffixChances(content, 'coat', 1, 'magic');
    expect(magic.get('sturdy')).toBeGreaterThan(0.45);
    expect(magic.get('sturdy')).toBeLessThan(0.55);
    expect(countAffixChances(content, 'coat', 5, 'rare').has('ofRest')).toBe(true);
    expect(countAffixChances(content, 'coat', 5, 'common').size).toBe(0);
});

it('measures what a base gives whoever wears nothing else', () => {
    expect(measureItem(content, 'coat', 1)).toEqual({ stats: { armor: 4 } });
    expect(measureItem(content, 'blade', 1)).toEqual({
        stats: {},
        weapon: { least: 4, most: 8, speed: 1.5, perSecond: 9 },
    });
});
