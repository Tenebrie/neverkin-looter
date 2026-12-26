import { expect, it } from 'vitest';
import type { AffixDef } from '../sim/affixes.ts';
import { getAlteredDef } from '../sim/affixes.ts';
import type { DamageMix } from '../sim/stats.ts';
import { content } from '../content/gameContent.ts';
import { getAffixTypes, getItemAlignment, listShares } from './alignmentBar.ts';

const sharesOf = (def: Parameters<typeof getItemAlignment>[0], ofAffixes?: DamageMix) =>
    listShares(getItemAlignment(def, ofAffixes)).map(({ type, share, isWeak }) => [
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
    const item = { id: 1, kind: 'ashSpear', affixes };
    const ofAffixes = getAffixTypes(content, item, ({ value }) => value);
    expect(sharesOf(getAlteredDef(content, item), ofAffixes)).toEqual([
        ['static', 30, false],
        ['kinetic', 70, true],
    ]);
});

it('adds an affix to weak alignment of its own type, and takes its place otherwise', () => {
    const staff = { types: { static: 0.5 }, weakType: 'cold' } as const;
    expect(sharesOf(staff, { fire: 0.5 })).toEqual([
        ['static', 50, false],
        ['fire', 50, false],
    ]);
    expect(sharesOf(staff, { cold: 0.5 })).toEqual([
        ['static', 33, false],
        ['cold', 33, false],
        ['cold', 33, true],
    ]);
});
