import { describe, expect, it } from 'vitest';
import { getKeyword, getKeywords, listMarkedWords } from '../client/keywords.ts';
import { describeAffix } from '../client/statText.ts';
import type { AffixDef } from '../sim/affixes.ts';
import {
    alterDef,
    getAffixDef,
    getRarity,
    listAffixesFor,
    RARITIES,
    rollItem,
} from '../sim/affixes.ts';
import { isGrown } from '../sim/grownItems.ts';
import type { ItemDef } from '../sim/items.ts';
import { getItemDef } from '../sim/items.ts';
import { getItemTags, getWeaponTags } from '../sim/itemTags.ts';
import { getPowerFactor } from '../sim/powerCurve.ts';
import { createRng } from '../sim/rng.ts';
import { restoreItem } from '../sim/savedGame.ts';
import { againstStatus } from './affixes/againstStatus.ts';
import { statsWithCondition } from './affixes/statWithCondition.ts';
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

it('reaches enough families for a legendary on every item, and three where nothing asks for a tag', () => {
    for (const [kind, def] of Object.entries<ItemDef>(items)) {
        // Nothing rolls on what grows on a body yet.
        if (def.memento || isGrown(content, kind)) continue;
        const families = (side: 'prefix' | 'suffix') =>
            new Set(
                listAffixesFor(content, def).flatMap(([, affix]) =>
                    affix.kind === side ? [affix.family] : [],
                ),
            ).size;
        const { least, ofEach } = RARITIES.legendary;
        const count = (side: 'prefix' | 'suffix') => Math.min(ofEach, families(side));
        expect(count('prefix') + count('suffix'), kind).toBeGreaterThanOrEqual(least);
        expect(families('suffix'), kind).toBeGreaterThanOrEqual(ofEach);
    }
});

/** What asks for a tag before anything in that slot can have it, on purpose, by the user's draft. */
const AHEAD = [
    ...['sharing', 'retorting'].flatMap((id) =>
        ['back', 'waist', 'legs'].map((slot) => `${id}: supporting on ${slot}`),
    ),
    ...['back', 'waist'].map((slot) => `ofTheLifeline: supporting on ${slot}`),
];

it('asks only for tags that some item in that slot has or can be given', () => {
    const inVain: string[] = [];
    const listTags = (def: ItemDef) => [
        ...getItemTags(def),
        ...listAffixesFor(content, def).flatMap(([, affix]) => getItemTags(alterDef(def, affix))),
    ];
    const all = Object.values(items as Record<string, ItemDef>);
    for (const [id, { rollsOn }] of Object.entries(affixes as Record<string, AffixDef>))
        for (const [slot, rule = 'any'] of Object.entries(rollsOn))
            for (const tag of rule === 'any' ? [] : rule)
                if (
                    !all.some(
                        (def) => [def.wornOn].flat().includes(slot) && listTags(def).includes(tag),
                    )
                )
                    inVain.push(`${id}: ${tag} on ${slot}`);
    expect(inVain.sort()).toEqual(AHEAD.sort());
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

it('has tiers that open one after another and are each better than the last, or grow from one', () => {
    for (const [id, { tiers, grows }] of Object.entries(affixes as Record<string, AffixDef>)) {
        if (grows) expect(tiers, id).toHaveLength(1);
        for (const [index, { level, min, max }] of tiers.entries()) {
            const before = tiers[index - 1];
            expect(max, id).toBeGreaterThanOrEqual(min);
            if (!before) continue;
            expect(min, id).toBeGreaterThan(before.max);
            expect(level, id).toBeGreaterThan(before.level);
        }
    }
});

it('ends no line of an affix with a full stop', () => {
    const lines = Object.entries(affixes as Record<string, AffixDef>).flatMap(([id, def]) => [
        ...describeAffix(content, { id: 1, kind: 'quiltedVest' }, { id, value: def.tiers[0]!.min }),
        { text: def.details ?? '' },
    ]);
    expect(lines.map(({ text }) => text).filter((text) => text.endsWith('.'))).toEqual([]);
});

it('gives a resistance to one of the two types that armor works against, or fortitude, in so many words', () => {
    const describeOne = (id: string, value: number) =>
        describeAffix(content, { id: 1, kind: 'quiltedVest' }, { id, value });
    const line = (text: string) => [{ text, conditional: false }];
    expect(describeOne('padded', 12)).toEqual(line('+12% [[physical resistance]]'));
    expect(describeOne('cushioned', 12)).toEqual(line('+12% [[kinetic resistance]]'));
    expect(describeOne('stubborn', 25)).toEqual(line('+25% fortitude'));
});

it('says in a few words what each affix does for evasion', () => {
    const describeOne = (id: string, value: number) =>
        describeAffix(content, { id: 1, kind: 'quiltedVest' }, { id, value });
    const line = (text: string) => [{ text, conditional: false }];
    expect(describeOne('slippery', 3)).toEqual(line('+3 evasion'));
    expect(describeOne('nimble', 1)).toEqual(line('+1 evasion charge'));
    expect(describeOne('nimble', 2)).toEqual(line('+2 evasion charges'));
    expect(describeOne('springy', 25)).toEqual(line('+25% evasion recovery'));
    expect(describeOne('unbothered', 4)).toEqual(line('+4 evasion threshold'));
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
            ...['healthy', 'rested', 'mighty', 'soothing', 'precise', 'ferocious', 'hasty'],
            ...['rhythmic', 'sturdy', 'slippery', 'humming', 'restless', 'unbothered'],
            ...['ofLastOrders', 'ofTheHarvest', 'ofTheLifeline'],
            ...['sharing', 'spiked', 'steadfast', 'bracing'],
            // In points, which are worth less with each level of whoever has them.
            ...['poised', 'flourishing', 'keenEyed', 'cruel', 'purposeful'],
            ...['supportingOneHanded', 'supportingTwoHanded'],
            ...[...Object.keys(statsWithCondition), ...Object.keys(againstStatus)],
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

it('stays on a saved weapon that has dealt another type since', () => {
    const affixes = [
        { id: 'sparking', value: 25 },
        { id: 'mightAgainstShocked', value: 12 },
    ];
    for (const kind of ['tarotDeck', 'silverNeedle']) {
        const item = restoreItem(content, { kind, level: 5, affixes }, 7);
        expect(item).toMatchObject({ id: 7, kind, level: 5, affixes });
        expect(getItemTags(items[kind as 'tarotDeck'])).toContain('astral');
    }
});

describe('the Altered family', () => {
    const weapons = Object.entries(items as Record<string, ItemDef>).filter(
        ([, def]) => def.weapon,
    );
    const listAltered = (def: ItemDef) =>
        listAffixesFor(content, def).filter(([, { family }]) => family === 'altered');

    it('has one version of each for every weapon, the stronger one for both hands', () => {
        const mostOf = (def: ItemDef, name: string) =>
            listAltered(def)
                .filter(([, affix]) => affix.name === name)
                .map(([, { tiers }]) => tiers.at(-1)?.max);
        for (const [kind, def] of weapons) {
            const isLarge = def.fills === 2;
            expect(mostOf(def, 'Supporting'), kind).toEqual([isLarge ? 20 : 10]);
            const isForSpells = def.weapon?.power === 'spell';
            expect(mostOf(def, 'Worried'), kind).toEqual(isForSpells ? [isLarge ? 12 : 6] : []);
        }
    });

    it('turns every weapon into each other type, and never into its own', () => {
        const types = ['astral', 'cold', 'fire', 'kinetic', 'life', 'nature', 'physical', 'static'];
        for (const [kind, def] of weapons) {
            const turned = listAltered(def).flatMap(([, { alters }]) => alters?.weakType ?? []);
            expect(turned.sort(), kind).toEqual(types.filter((type) => type !== def.weakType));
        }
    });

    it('opens a weapon to the buildup of what it deals, and to what supports', () => {
        const rng = createRng(3);
        const buildUps = { kindled: 'smouldering', rimebound: 'frosted', weighted: 'jarring' };
        for (const [altering, buildUp] of Object.entries(buildUps)) {
            const wanted = [altering, buildUp];
            const { affixes: rolled = [] } = rollItem(
                content,
                'harbourCutlass',
                6,
                'legendary',
                rng,
                { wanted },
            );
            expect(rolled.map(({ id }) => id)).toEqual(expect.arrayContaining(wanted));
            expect(rolled.map(({ id }) => id)).not.toContain('lacerating');
        }
        const plain = items.harbourCutlass;
        expect(getItemTags(plain)).not.toContain('supporting');
        expect(listAffixesFor(content, plain).map(([id]) => id)).not.toContain('sharing');
    });
});
