import { expect, it } from 'vitest';
import type { AffixDef } from '../sim/affixes.ts';
import { content } from '../content/gameContent.ts';
import { getItemAlignment, listShares, withAffixTypes } from './alignmentBar.ts';

const sharesOf = (def: Parameters<typeof getItemAlignment>[0]) =>
    listShares(getItemAlignment(def)).map(({ type, share, isWeak }) => [
        type,
        Math.round(share * 100),
        isWeak,
    ]);

it('fills what a weapon leaves of 100% with its weak alignment', () => {
    expect(sharesOf({ weakType: 'physical' })).toEqual([['physical', 100, true]]);
    expect(sharesOf({ types: { static: 0.4, cold: 0.3 }, weakType: 'physical' })).toEqual([
        ['static', 40, false],
        ['cold', 30, false],
        ['physical', 30, true],
    ]);
    expect(sharesOf({ types: { fire: 1 }, weakType: 'physical' })).toEqual([['fire', 100, false]]);
});

it('keeps the two apart when they are of one type', () => {
    expect(sharesOf({ types: { physical: 0.3 }, weakType: 'physical' })).toEqual([
        ['physical', 30, false],
        ['physical', 70, true],
    ]);
});

it('leaves the rest open for an item that deals nothing itself', () => {
    expect(sharesOf({ types: { fire: 0.2, cold: 0.2 } })).toEqual([
        ['fire', 20, false],
        ['cold', 20, false],
    ]);
    expect(sharesOf({})).toEqual([]);
});

it('shares the bar out above 100%', () => {
    expect(listShares({ own: { fire: 0.5, cold: 1.5 }, weak: {} })).toEqual([
        { type: 'fire', share: 0.25, isWeak: false },
        { type: 'cold', share: 0.75, isWeak: false },
    ]);
});

it('counts what the affixes of an item align with, before its weak alignment', () => {
    const [weighted] = Object.entries((content.affixes ?? {}) as Record<string, AffixDef>).find(
        ([, { alters }]) => alters?.weakType === 'kinetic',
    )!;
    const affixes = [
        { id: weighted, value: 1 },
        { id: 'galvanised', value: 30 },
    ];
    const def = withAffixTypes(content, { id: 1, kind: 'ashSpear', affixes }, ({ value }) => value);
    expect(sharesOf(def)).toEqual([
        ['static', 30, false],
        ['kinetic', 70, true],
    ]);
});
