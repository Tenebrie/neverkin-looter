import { expect, it } from 'vitest';
import { getKeyword, getKeywords, listMarkedWords } from '../client/keywords.ts';
import { describeAffix } from '../client/statText.ts';
import type { AffixDef } from '../sim/affixes.ts';
import { getAffixDef, getRarity, listAffixesFor, RARITIES, rollItem } from '../sim/affixes.ts';
import type { ItemDef } from '../sim/items.ts';
import { getItemDef } from '../sim/items.ts';
import { getWeaponTags, hasTag } from '../sim/itemTags.ts';
import { getPowerFactor } from '../sim/powerCurve.ts';
import { createRng } from '../sim/rng.ts';
import { affixes } from './allAffixes.ts';
import { items } from './allItems.ts';
import { outfits } from './allOutfits.ts';
import type { Wearable } from './defineItem.ts';
import { content } from './gameContent.ts';
import { itemTags } from './itemTags.ts';

const WEARABLES: readonly Wearable[] = [
    'head',
    'torso',
    'waist',
    'legs',
    'hands',
    'feet',
    'hooves',
    'back',
    'weapon',
];

it('rolls only on what can be worn, from the first level, with a word that says what it is', () => {
    for (const [id, def] of Object.entries(affixes)) {
        expect(
            Object.keys(def.rollsOn).every((slot) => WEARABLES.includes(slot as Wearable)),
            id,
        ).toBe(true);
        expect(def.tiers[0]?.level, id).toBe(1);
        expect(def.name.startsWith('of ')).toBe(def.kind === 'suffix');
    }
});

it('reaches three prefix families and three suffix families on every item', () => {
    for (const [kind, def] of Object.entries(items)) {
        const families = (side: 'prefix' | 'suffix') =>
            new Set(
                listAffixesFor(content, def).flatMap(([, affix]) =>
                    affix.kind === side ? [affix.family] : [],
                ),
            ).size;
        // As many as a legendary has of each.
        expect(families('prefix'), kind).toBeGreaterThanOrEqual(RARITIES.legendary.ofEach);
        expect(families('suffix'), kind).toBeGreaterThanOrEqual(RARITIES.legendary.ofEach);
    }
});

it('asks only for tags that some item in that slot has', () => {
    const all = Object.values(items as Record<string, ItemDef>);
    for (const [id, { rollsOn }] of Object.entries(affixes as Record<string, AffixDef>))
        for (const [slot, rule = 'any'] of Object.entries(rollsOn))
            for (const tag of rule === 'any' ? [] : rule)
                expect(
                    all.some((def) => [def.wornOn].flat().includes(slot) && hasTag(def, tag)),
                    `${id}: ${tag} on ${slot}`,
                ).toBe(true);
});

it('gives items only tags that it explains, and none that weapons have anyway', () => {
    const all = Object.values(items as Record<string, ItemDef>);
    const given = all.flatMap(({ tags = [] }) => tags);
    expect(given.filter((tag) => !Object.hasOwn(itemTags, tag))).toEqual([]);
    const derived = all.flatMap(getWeaponTags);
    expect(Object.keys(itemTags).filter((tag) => derived.includes(tag))).toEqual([]);
});

it('rolls every piece as legendary, gives feet and hooves movement first, and says what every affix does', () => {
    const pieces = Object.values(outfits).flatMap(({ kinds }) => kinds);
    for (const [index, kind] of pieces.entries()) {
        const rolled = rollItem(content, kind, 10, 'legendary', createRng(index));
        const item = { id: index, ...rolled };
        expect(getRarity(item), kind).toBe('legendary');
        const wornOn = [getItemDef(content, kind).wornOn].flat();
        const [prefix] = (rolled.affixes ?? []).filter(
            ({ id }) => getAffixDef(content, id).kind === 'prefix',
        );
        if (wornOn.includes('feet') || wornOn.includes('hooves'))
            expect(prefix && getAffixDef(content, prefix.id).family).toBe('movement');
        for (const affix of rolled.affixes ?? [])
            expect(describeAffix(content, item, affix).length, affix.id).toBeGreaterThan(0);
    }
});

it('marks only keywords that exist, in what affixes say', () => {
    const keywords = getKeywords(content);
    const unknown = Object.entries(affixes as Record<string, AffixDef>).flatMap(([id, { tiers }]) =>
        describeAffix(content, { id: 1, kind: 'quiltedVest' }, { id, value: tiers[0]!.min })
            .flatMap(({ text }) => listMarkedWords(text))
            .filter((word) => !getKeyword(keywords, word))
            .map((word) => `${id}: ${word}`),
    );
    expect(unknown).toEqual([]);
});

it('names only buffs that exist as those that go with an affix', () => {
    const named = Object.values(affixes as Record<string, AffixDef>).flatMap(
        ({ ownBuffs = [] }) => ownBuffs,
    );
    expect(named.filter((buff) => !Object.hasOwn(content.buffs, buff))).toEqual([]);
});

it('rolls every piece as magic, rare and legendary, at the level asked for', () => {
    const pieces = Object.values(outfits).flatMap(({ kinds }) => kinds);
    for (const [index, kind] of pieces.entries()) {
        for (const rarity of ['magic', 'rare', 'legendary'] as const) {
            const rolled = rollItem(content, kind, 10, rarity, createRng(index));
            expect(getRarity(rolled), kind).toBe(rarity);
            expect(rolled.level).toBe(10);
        }
    }
});

it('grows only affixes that give amounts with the level, by which their tooltip differs', () => {
    const growing = Object.entries(affixes).flatMap(([id, def]) => (def.grows ? [id] : []));
    // Any other would be a percentage, a duration, a distance or a count.
    expect(growing.sort()).toEqual(
        [
            ...['ofLastOrders', 'ofPlanting', 'ofTheHarvest', 'ofTheLifeline'],
            ...['retorting', 'sharing', 'spiked', 'steadfast', 'bracing'],
            // In points, which are worth less with each level of whoever has them.
            ...['poised', 'flourishing', 'keenEyed', 'cruel', 'ofNerve', 'purposeful'],
        ].sort(),
    );
    const item = { id: 1, kind: 'quiltedVest' };
    for (const id of growing) {
        const { min } = affixes[id as keyof typeof affixes].tiers[0]!;
        // In whole numbers, the smallest take a few levels.
        const [first, second] = [1, 5].map((level) =>
            describeAffix(content, item, {
                id,
                value: Math.round(min * getPowerFactor(level)),
            }),
        );
        expect(second, id).not.toEqual(first);
    }
});
