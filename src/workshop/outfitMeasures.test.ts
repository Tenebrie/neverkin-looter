import { describe, expect, it } from 'vitest';
import { outfitContent as content, workshopOutfits } from '../../tests/support/workshopOutfits.ts';
import { outfits } from '../content/allOutfits.ts';
import { content as game } from '../content/gameContent.ts';
import { FEET_SPEED } from '../content/feetSpeed.ts';
import type { StatLine } from '../sim/stats.ts';
import { getWorthOf } from './itemMeasures.ts';
import {
    COMPANIES,
    filterOutfits,
    groupByPair,
    listRivals,
    listWorn,
    measureOutfits,
    pairStats,
    shareStats,
    sortOutfits,
    sumStats,
} from './outfitMeasures.ts';

const all = measureOutfits(content, workshopOutfits);
const [tailors, , bakers] = all;
const ids = (some: readonly { id: string }[]) => some.map(({ id }) => id);

describe('what is measured of outfits', () => {
    it('puts each after the one that it takes over from', () => {
        expect(all).toMatchObject([
            { id: 'tailors', line: 'tailors', depth: 0, doesDrop: true },
            { id: 'drapers', line: 'tailors', depth: 1, follows: 'tailors' },
            { id: 'bakers', line: 'bakers', depth: 0 },
        ]);
    });

    it('is what one person wears, legs or a back, without feet and hooves', () => {
        expect(tailors?.stats).toEqual({ armor: 100, might: 40 });
    });

    it('has every implicit as players read it, with how many pieces it needs', () => {
        expect(tailors?.implicits).toEqual([
            { on: 'tailorsThimbles', pieces: 3, text: 'Prick for 7 while [[unarmed]]' },
            { on: 'tailorsSlippers', pieces: 1, text: 'Walk softly' },
        ]);
        expect(bakers?.implicits).toEqual([]);
    });

    it('covers every outfit of the game', () => {
        const found = measureOutfits(game, outfits);
        expect(ids(found).toSorted()).toEqual(Object.keys(outfits).toSorted());
        // Each has a place in the table of pairs.
        for (const { id, stats } of found)
            expect(COMPANIES, id).toContain(pairStats(stats)?.company);
    });
});

describe('what a body wears of an outfit', () => {
    const wear = (name: string) => {
        const worn = listWorn(content, content.bodies![name]!, tailors!.kinds);
        return {
            kinds: worn.map(({ kind }) => kind),
            stats: sumStats(
                content,
                worn.flatMap(({ kind }) => kind ?? []),
            ),
        };
    };

    it('goes by its places, but those for weapons', () => {
        const both = ['tailorsCoat', 'tailorsThimbles'];
        expect(wear('biped').kinds).toEqual([...both, 'tailorsKilt', 'tailorsSlippers']);
        expect(wear('deer').kinds).toEqual([
            ...both,
            ...['tailorsBlanket', 'tailorsSocks', 'tailorsSocks'],
        ]);
        expect(wear('bird').kinds).toEqual([...both, 'tailorsKilt', undefined]);
    });

    it('counts what is worn twice twice', () => {
        const stats = { armor: 100, might: 40 };
        expect(wear('biped').stats).toEqual({ ...stats, movementSpeed: FEET_SPEED });
        expect(wear('deer').stats).toEqual({ ...stats, movementSpeed: 2 * FEET_SPEED });
        expect(wear('bird').stats).toEqual(stats);
    });
});

it('shares stats out by what they are worth, in the order of tooltips', () => {
    const shares = shareStats(content, { might: 40, armor: 100 });
    expect(shares.map(({ stat, amount, text }) => [stat, amount, text])).toEqual([
        ['armor', 100, '100'],
        ['might', 40, '40'],
    ]);
    const [armor, might] = [getWorthOf('armor', 100), getWorthOf('might', 40)];
    expect(shares[0]?.share).toBeCloseTo(armor / (armor + might));
    expect(shares[0]!.share + shares[1]!.share).toBeCloseTo(1);
    expect(shareStats(content, {})).toEqual([]);
});

describe('the list', () => {
    const any = { having: [], implicit: '', from: 0, to: 0 } as const;

    it.each([
        ['a stat', { having: ['might'] }, ['tailors', 'drapers']],
        ['all of several stats', { having: ['might', 'evasion'] }, []],
        ['an implicit', { implicit: 'there' }, ['tailors']],
        ['no implicit', { implicit: 'missing' }, ['drapers', 'bakers']],
        ['high levels', { from: 8 }, ['drapers']],
        ['low levels', { to: 7 }, ['tailors', 'bakers']],
        ['levels that both drop at', { from: 7, to: 8 }, ['tailors', 'drapers', 'bakers']],
    ] as const)('can be narrowed down to %s', (_, some, expected) => {
        expect(ids(filterOutfits(all, { ...any, ...some }))).toEqual(expected);
    });

    it.each([
        ['', ['tailors', 'drapers', 'bakers']],
        ['name', ['bakers', 'tailors', 'drapers']],
        ['-name', ['tailors', 'drapers', 'bakers']],
        ['-level', ['tailors', 'drapers', 'bakers']],
        ['evasion', ['bakers', 'tailors', 'drapers']],
        ['-evasion', ['bakers', 'tailors', 'drapers']],
        ['constructor', ['tailors', 'drapers', 'bakers']],
    ])('sorted by “%s” keeps those of a line together', (sort, expected) => {
        expect(ids(sortOutfits(all, sort))).toEqual(expected);
    });
});

describe('the pairs of stats', () => {
    it.each<[StatLine, ReturnType<typeof pairStats>]>([
        [
            { armor: 10, might: 100 },
            { defence: 'armor', company: 'might' },
        ],
        [{ evasion: 10 }, { defence: 'evasion', company: 'nothing' }],
        [
            { barrier: 10, fireResistance: 5 },
            { defence: 'barrier', company: 'resistance' },
        ],
        [
            { armor: 1, barrier: 50 },
            { defence: 'barrier', company: 'armor' },
        ],
        [{ might: 10 }, undefined],
    ])('of %j', (stats, expected) => {
        expect(pairStats(stats)).toEqual(expected);
    });

    it('have the outfits that give both', () => {
        const byPair = groupByPair(all);
        expect(ids(byPair.get('armor might') ?? [])).toEqual(['tailors', 'drapers']);
        expect(ids(byPair.get('evasion nothing') ?? [])).toEqual(['bakers']);
        expect(byPair.get('barrier might')).toBeUndefined();
    });

    it('leave out what clothes never give, and what no stat is', () => {
        const names: readonly string[] = COMPANIES;
        for (const one of ['attackDamage', 'spellPower', 'attackSpeed', 'damagePerSecond'])
            expect(names).not.toContain(one);
    });
});

it('names the implicits on the same place, which are never worn at once', () => {
    const wanted = (id: string, on: string | null) =>
        listRivals(content, all, { id, on }).map(({ implicit }) => implicit.on);
    expect(wanted('bakers', 'bakersMitts')).toEqual(['tailorsThimbles']);
    expect(wanted('bakers', 'bakersApron')).toEqual([]);
    expect(wanted('bakers', null)).toEqual([]);
    expect(wanted('tailors', 'tailorsThimbles')).toEqual([]);
});
