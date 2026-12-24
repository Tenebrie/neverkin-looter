import { expect, it } from 'vitest';
import { workshopContent as base } from '../../tests/support/workshopContent.ts';
import { defineAffix } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { applyDraft } from './applyDraft.ts';
import { issueRules } from './issueRules.ts';

/** What a rule finds, as `<what it is about>: <text>`. */
function find(rule: string, { items, affixes }: Pick<Content, 'items' | 'affixes'> = {}) {
    const content = {
        ...base,
        items: { ...base.items, ...items },
        affixes: { ...base.affixes, ...affixes },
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
    const lost = { ...sturdy, rollsOn: ['tail'] };
    const late = { ...sturdy, tiers: [{ level: 99, min: 1, max: 1 }] };
    expect(find('rollsNowhere')).toEqual([]);
    expect(find('rollsNowhere', { affixes: { lost, late } })).toEqual([
        'lost: No item can have it',
        'late: No tier up to level 10',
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
        ...{ name: 'Odd', kind: 'prefix', family: 'odd', rollsOn: ['chest'] },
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
});

it('finds bases far from the others of their place, but no uniques', () => {
    expect(find('farBudget')).toEqual([]);
    const plate = { ...coat, stats: { armor: 40 } };
    const curio = { ...coat, stats: { armor: 40 }, react: { kill() {} } };
    const found = find('farBudget', { items: { plate, curio } });
    expect(found).toHaveLength(1);
    expect(found?.[0]).toMatch(/^plate: .+ points on Chest, where the middle is /);
});
