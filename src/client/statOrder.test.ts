import { expect, it } from 'vitest';
import type { AffixDef } from '../sim/affixes.ts';
import { content } from '../content/gameContent.ts';
import { findStatRank, listStatLines, listStats, sortAffixes } from './statOrder.ts';

const sort = (...ids: string[]) => {
    const affixes = ids.map((id) => ({ id, value: 10 }));
    return sortAffixes(content, { id: 1, kind: 'nailGun', affixes }).map(({ id }) => id);
};

it('lists affixes by their stats, as the character sheet does', () => {
    expect(
        sort('ferocityAgainstDazed', 'ofTheHarvest', 'precisionAgainstDazed', 'mightAgainstDazed'),
    ).toEqual([
        ...['mightAgainstDazed', 'precisionAgainstDazed', 'ferocityAgainstDazed'],
        'ofTheHarvest',
    ]);
});

it('keeps prefixes before suffixes, and those alike as they were', () => {
    expect(sort('mightAgainstFrozen', 'poised', 'mightAgainstDazed')).toEqual([
        ...['poised', 'mightAgainstFrozen', 'mightAgainstDazed'],
    ]);
});

it('knows the place of every stat that an affix gives', () => {
    const affixes = Object.entries((content.affixes ?? {}) as Record<string, AffixDef>);
    const unknown = affixes.flatMap(([id, def]) =>
        listStatLines(def, { id: 1, kind: 'nailGun' }, { id, value: 10 })
            .flatMap(listStats)
            .filter(([stat]) => findStatRank(stat) === undefined),
    );
    expect(unknown).toEqual([]);
});
