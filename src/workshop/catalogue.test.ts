import { describe, expect, it } from 'vitest';
import { getStatName } from '../client/statText.ts';
import { defineHigherBase } from '../content/defineHigherBase.ts';
import { content as game } from '../content/gameContent.ts';
import { describeField, getFieldLabel } from '../net/workshopChangeText.ts';
import type { ItemDef } from '../sim/items.ts';
import type { StatName } from '../sim/stats.ts';
import { workshopContent as content } from '../../tests/support/workshopContent.ts';
import {
    describeDropLevels,
    findRelatedBases,
    fitLevel,
    getTopLevel,
    listLevels,
    listTagsOf,
} from './catalogue.ts';

describe('the levels of an item', () => {
    const low = { dropLevels: { from: 1, to: 5 } };
    const high = { dropLevels: { from: 6 } };

    it('are those it drops at', () => {
        expect(listLevels(low)).toEqual([1, 2, 3, 4, 5]);
        expect([low, high, {}].map(describeDropLevels)).toEqual([
            'levels 1–5',
            'levels 6–10',
            undefined,
        ]);
        expect([low, high, {}].map(getTopLevel)).toEqual([5, 10, 10]);
    });

    it('take the place of one that it doesn’t drop at', () => {
        expect([low, high, {}].map((def) => fitLevel(def, 3))).toEqual([3, 6, 3]);
        expect([low, high, {}].map((def) => fitLevel(def, 7))).toEqual([5, 7, 7]);
    });
});

it('lists every tag of a weapon once', () => {
    const { weapon } = content.items?.blade ?? {};
    if (!weapon) throw new Error('The content of these tests has changed');
    expect(listTagsOf(weapon)).toEqual(['sword', 'melee', 'attack']);
    expect(listTagsOf({ ...weapon, fights: 'mixed', tags: ['light', 'melee'] })).toEqual([
        ...['sword', 'mixed', 'melee', 'ranged', 'attack', 'light'],
    ]);
});

it('knows which base another was worked out from', () => {
    const lower = content.items?.blade as Parameters<typeof defineHigherBase>[0];
    const image = { alt: 'A sabre.' };
    const higher = defineHigherBase(lower, { name: 'Sabre', flavor: '', image }) as ItemDef;
    const both = { items: { ...content.items, higher } };
    expect(findRelatedBases(both, 'higher').lower?.[0]).toBe('blade');
    expect(findRelatedBases(both, 'blade').higher?.[0]).toBe('higher');
    expect(findRelatedBases(both, 'coat')).toEqual({ lower: undefined, higher: undefined });
});

describe('fields in words', () => {
    it('name every stat of a base as the game’s tooltips do', () => {
        const bases = Object.values(game.items) as ItemDef[];
        const stats = [...new Set(bases.flatMap(({ stats = {} }) => Object.keys(stats)))];
        expect(stats).not.toEqual([]);
        for (const stat of stats)
            expect(getFieldLabel(`stats.${stat}`, game)).toBe(getStatName(game, stat as StatName));
    });

    it('say what they mean, also when there is nothing', () => {
        expect(describeField('stats.haste', 0.06)).toBe('6%');
        expect(describeField('stats.fireResistance', 10)).toBe('10');
        expect(describeField('onWeapons', { with: 'singleWielding' })).toBe('only single wielding');
        expect(describeField('onWeapons', { without: 'ranged' })).toBe('all but ranged');
        expect(describeField('onWeapons', null)).toBe('any weapon');
        expect(describeField('dropLevels', { from: 6 })).toBe('level 6 and up');
        expect(describeField('dropLevels', null)).toBe('every level');
        expect(describeField('rollsOn', ['head', 'mainHand'])).toBe('head, main hand');
    });
});
