import { expect, it } from 'vitest';
import { workshopContent as base } from '../../tests/support/workshopContent.ts';
import { defineAffix } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { applyDraft } from './applyDraft.ts';
import { issueRules } from './issueRules.ts';

/** What a rule finds, as `<what it is about>: <text>`. */
function find(
    rule: string,
    { items, affixes, itemTags = {} }: Pick<Content, 'items' | 'affixes' | 'itemTags'> = {},
) {
    const content = {
        ...base,
        items: { ...base.items, ...items },
        affixes: { ...base.affixes, ...affixes },
        itemTags,
    };
    const found = issueRules.find(({ id }) => id === rule)?.find(applyDraft(content, []));
    return found?.map(({ about, text }) => `${about.id}: ${text}`);
}
const { coat, relic } = base.items ?? {};
const { sturdy } = base.affixes ?? {};
if (!coat || !relic || !sturdy) throw new Error('The content of these tests has changed');

it('finds places with too few families for a legendary', () => {
    expect(find('tooFewFamilies')).toEqual([
        'chest: 2 prefix families for everything on Chest, of 3',
        'chest: 1 suffix family for everything on Chest, of 3',
        'head: 1 prefix family for everything on Head, of 3',
        'head: 0 suffix families for everything on Head, of 3',
        'hand: 0 prefix families for everything on Hand, of 3',
        'hand: 0 suffix families for everything on Hand, of 3',
    ]);
});

it('finds affixes that nothing can roll', () => {
    const lost = { ...sturdy, rollsOn: { tail: 'any' as const } };
    const late = { ...sturdy, tiers: [{ level: 99, min: 1, max: 1 }] };
    expect(find('rollsNowhere')).toEqual([]);
    expect(find('rollsNowhere', { affixes: { lost, late } })).toEqual([
        'lost: No item can have it',
        'late: No tier up to level 10, the highest of what can have it',
    ]);
});

it('finds items without a picture, a model or, for uniques, flavour', () => {
    const unseen = { ...coat };
    delete unseen.image;
    const bare = { ...relic };
    delete bare.wornModel;
    delete bare.flavor;
    expect(find('missingParts')).toEqual([]);
    expect(find('missingParts', { items: { unseen, bare } })).toEqual([
        'unseen: No picture',
        'bare: No worn model, no flavour',
    ]);
});

it('finds marked words that nothing explains', () => {
    const sworn = { ...coat, effect: 'Gives [[honour]] and [[armors]].' };
    const odd = defineAffix({
        ...{ name: 'Odd', kind: 'prefix', family: 'odd', rollsOn: { chest: 'any' } },
        tiers: [{ level: 1, min: 1, max: 1 }],
        describe: () => 'Leaves [[some|dust]].',
    });
    expect(find('unknownKeywords')).toEqual([]);
    expect(find('unknownKeywords', { items: { sworn }, affixes: { odd } })).toEqual([
        'sworn: [[honour]]',
        'odd: [[dust]]',
    ]);
});

it('finds affixes that share a word, apart from little ones', () => {
    const ofTheSturdy = { ...sturdy, name: 'of the Sturdy' };
    const ofTheRoad = { ...sturdy, name: 'of the Road' };
    expect(find('sameWord', { affixes: { ofTheSturdy, ofTheRoad } })).toEqual([
        'sturdy: “sturdy” is also in of the Sturdy',
        'ofTheSturdy: “sturdy” is also in Sturdy',
    ]);
    // A stronger version of the same, which no item has as well.
    expect(find('sameWord', { affixes: { sturdier: sturdy } })).toEqual([]);
});

it('finds tags that nothing has or asks for, and affixes that ask in vain', () => {
    const itemTags = { light: { name: 'light', description: '' } };
    const lightCoat = { ...coat, tags: ['light'] };
    const airy = { ...sturdy, rollsOn: { chest: ['light'] } as const };
    const vain = { ...sturdy, rollsOn: { head: ['light', 'sword'], hand: ['sword'] } as const };
    expect(find('uselessTags', { itemTags })).toEqual([
        'light: No item has it. No affix or skill asks for it',
    ]);
    expect(find('uselessTags', { itemTags, affixes: { airy } })).toEqual(['light: No item has it']);
    const both = { itemTags, items: { coat: lightCoat }, affixes: { airy } };
    expect(find('uselessTags', both)).toEqual([]);
    expect(find('askedInVain', both)).toEqual([]);
    // On a coat is not on a hat.
    expect(find('askedInVain', { ...both, affixes: { vain } })).toEqual([
        'vain: Nothing on Head is or becomes “light”, only on Chest',
        'vain: Nothing on Head is or becomes “sword”, only on Hand',
    ]);
    expect(find('unknownTags', both)).toEqual([]);
    expect(find('unknownTags', { items: { coat: lightCoat } })).toEqual(['coat: “light”']);
});

it('goes by the levels that an item drops at', () => {
    const early = { ...coat, dropLevels: { from: 1, to: 5 } };
    const late = { ...coat, dropLevels: { from: 6 }, stats: { armor: 40 } };
    // Three of each, which are far from each other but never drop together.
    const items = {
        ...{ early1: early, early2: early, early3: early },
        ...{ late1: late, late2: late, late3: late },
        // Always about, next to three others either way.
        ...{ coat: late, vest: early, robe: { ...coat, stats: { armor: 40 } } },
    };
    expect(find('farBudget', { items })).toEqual([
        'robe: 176.0 points on Chest at levels 1–5, where the middle is 17.6',
    ]);
    // What an item needs a higher level for than it ever has, it can't have.
    const lateTier = {
        ...sturdy,
        rollsOn: { tail: 'any' as const },
        tiers: [{ level: 6, min: 1, max: 1 }],
    };
    const tail = { ...early, wornOn: 'tail' };
    expect(find('rollsNowhere', { items: { tail }, affixes: { lateTier } })).toEqual([
        'lateTier: No tier up to level 5, the highest of what can have it',
    ]);
});

it('finds bases far from the others of their place, but no uniques', () => {
    expect(find('farBudget')).toEqual([]);
    const plate = { ...coat, stats: { armor: 40 } };
    const curio = { ...coat, stats: { armor: 40 }, react: { kill() {} } };
    const found = find('farBudget', { items: { plate, curio } });
    expect(found).toHaveLength(1);
    expect(found?.[0]).toMatch(/^plate: .+ points on Chest, where the middle is /);
});

it('finds affixes whose text doesn’t say what they roll', () => {
    const silent = { ...sturdy, describe: () => 'Blocks 5 damage.' };
    const steady = { ...silent, tiers: [{ level: 1, min: 5, max: 5 }] };
    expect(find('fixedNumbers')).toEqual([]);
    expect(find('fixedNumbers', { affixes: { silent, steady } })).toEqual([
        'silent: It rolls 10 to 20',
    ]);
});

it('finds families with members of both kinds, and words without a meaning', () => {
    expect(find('mixedFamilies')).toEqual([]);
    const ofGuard = { ...sturdy, name: 'of Guard', kind: 'suffix' as const };
    expect(find('mixedFamilies', { affixes: { ofGuard } })).toEqual([
        'ofGuard: A suffix in “Guard”, with Sturdy',
    ]);
    expect(find('noMeaning', { itemTags: { odd: { name: 'odd', description: ' ' } } })).toEqual([
        'odd: “odd”',
    ]);
});

it('asks for a tag in vain only where no affix can give it, and nothing of what is shelved', () => {
    const itemTags = { light: { name: 'light', description: 'Weighs little.' } };
    const asker = { ...sturdy, rollsOn: { chest: ['light'], head: ['light'] } as const };
    const airy = {
        ...{ ...sturdy, family: 'air', rollsOn: { chest: 'any' } as const },
        alters: { tags: ['light'] } as const,
    };
    expect(find('askedInVain', { itemTags, affixes: { asker, airy } })).toEqual([
        'asker: Nothing on Head is or becomes “light”, only on Chest',
    ]);
    expect(find('uselessTags', { itemTags, affixes: { asker, airy } })).toEqual([]);
    const gone = { ...airy, shelved: true as const };
    expect(find('askedInVain', { itemTags, affixes: { asker, airy: gone } })).toEqual([
        'asker: Nothing on Chest, Head is or becomes “light”',
    ]);
    const shelved = { ...asker, shelved: true as const };
    for (const rule of ['askedInVain', 'rollsNowhere'])
        expect(find(rule, { itemTags, affixes: { asker: shelved } })).toEqual([]);
    expect(find('rollsNowhere', { itemTags, affixes: { asker } })).toEqual([
        'asker: No item can have it',
    ]);
    expect(find('rollsNowhere', { itemTags, affixes: { asker, airy } })).toEqual([]);
});
