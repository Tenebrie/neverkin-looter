import { describe, expect, it } from 'vitest';
import type { ItemDef, SlotDef, StatLine } from '../sim/api.ts';
import { fitsSlot } from '../sim/items.ts';
import { cervitaurBody } from './bodies/cervitaurBody.ts';
import { humanBody } from './bodies/humanBody.ts';
import { outfits } from './allOutfits.ts';
import { items } from './allItems.ts';
import { listBaseStats } from '../client/statText.ts';
import { content } from './gameContent.ts';
import type { Outfit } from './defineOutfit.ts';
import { defineOutfit, OUTFIT_SHARES } from './defineOutfit.ts';
import {
    getLowerBase,
    growBase,
    hasDrops,
    HIGHER_LEVELS,
    THIRD_LEVELS,
} from './defineHigherBase.ts';
import { FEET_SPEED } from './feetSpeed.ts';

const piece = (
    name: string,
    wornOn: 'head' | 'torso' | 'hands' | 'legs' | 'back' | 'feet' | 'hooves',
) => ({
    name,
    wornOn,
    alt: `A ${name.toLowerCase()}.`,
});

const tailors = defineOutfit({
    name: 'Tailor’s',
    look: 'Tweed.',
    stats: { armor: 10, health: 7, naturalHealthRecovery: 1, haste: 12, coldResistance: 30 },
    pieces: {
        tailorsCoat: piece('Coat', 'torso'),
        tailorsThimbles: piece('Thimbles', 'hands'),
        tailorsTrousers: piece('Trousers', 'legs'),
        tailorsSaddlePad: piece('Saddle Pad', 'back'),
        tailorsShoes: piece('Shoes', 'feet'),
        tailorsHoofPads: piece('Hoof Pads', 'hooves'),
    },
});

/** What some items add up to, without the move speed of shoes and hooves. */
function addUp(...defs: ItemDef[]): Record<string, number> {
    const sum: Record<string, number> = {};
    for (const def of defs)
        for (const [stat, value] of Object.entries(def.stats ?? {}))
            if (stat !== 'movementSpeed') sum[stat] = (sum[stat] ?? 0) + value;
    return sum;
}

function expectClose(actual: Record<string, number>, expected: StatLine) {
    expect(Object.keys(actual).sort()).toEqual(Object.keys(expected).sort());
    for (const [stat, value] of Object.entries(expected)) expect(actual[stat]).toBeCloseTo(value);
}

const pieceFor = (outfit: Outfit<string>, wornOn: string) =>
    Object.values(outfit.items).find((item) => item.wornOn === wornOn)!;

describe('an outfit', () => {
    it('names its pieces after it, and draws them in its look', () => {
        const { tailorsCoat } = tailors.items;
        expect(tailorsCoat.name).toBe('Tailor’s Coat');
        expect(tailorsCoat.image).toEqual({ alt: 'A coat.', look: 'Tweed.' });
        expect(tailors.kinds).toEqual([
            'tailorsCoat',
            'tailorsThimbles',
            'tailorsTrousers',
            'tailorsSaddlePad',
            'tailorsShoes',
            'tailorsHoofPads',
        ]);
    });

    it('shares its stats out so that each body’s pieces add up to them', () => {
        const { tailorsCoat, tailorsThimbles, tailorsTrousers, tailorsSaddlePad } = tailors.items;
        expectClose(addUp(tailorsCoat, tailorsThimbles, tailorsTrousers), tailors.stats);
        expectClose(addUp(tailorsCoat, tailorsThimbles, tailorsSaddlePad), tailors.stats);
    });

    it('gives each slot its share, in whole points, tenths of health recovery and hundredths of shares', () => {
        const { tailorsCoat, tailorsThimbles, tailorsTrousers } = tailors.items;
        // Armor 10 is 4.5, 3.5 and 2, and the point left over goes to the coat, first in a tie.
        // Health 7 is 3.15, 2.45 and 1.4, and its point goes to the largest remainder.
        expect(tailorsCoat.stats).toEqual({
            armor: 5,
            health: 3,
            naturalHealthRecovery: 0.5,
            haste: 6,
            coldResistance: 14,
        });
        expect(tailorsTrousers.stats).toEqual({
            armor: 3,
            health: 3,
            naturalHealthRecovery: 0.3,
            haste: 4,
            coldResistance: 10,
        });
        expect(tailorsThimbles.stats).toEqual({
            armor: 2,
            health: 1,
            naturalHealthRecovery: 0.2,
            haste: 2,
            coldResistance: 6,
        });
        expect(OUTFIT_SHARES.torso + OUTFIT_SHARES.legs + OUTFIT_SHARES.hands).toBeCloseTo(1);
    });

    it('gives shoes and each pair of hooves move speed alone, as much each', () => {
        const { tailorsShoes, tailorsHoofPads } = tailors.items;
        expect(tailorsShoes.stats).toEqual({ movementSpeed: FEET_SPEED });
        expect(tailorsHoofPads.stats).toEqual({ movementSpeed: FEET_SPEED });
    });

    it('gives a hat its share on top, and takes nothing from the other pieces for it', () => {
        const { name, look, stats, pieces } = tailors;
        const { items: withHat } = defineOutfit({
            ...{ name, look, stats },
            pieces: { tailorsHat: piece('Hat', 'head'), ...pieces },
        });
        const { tailorsHat, ...others } = withHat;
        expect(tailorsHat.stats).toEqual({
            armor: 2,
            health: 1,
            naturalHealthRecovery: 0.2,
            haste: 2,
            coldResistance: 6,
        });
        expect(others).toEqual(tailors.items);
    });

    it('grows from the first of its line, however many came between, and drops only where rifts go', () => {
        const follow = (follows: Outfit<string>, name: string) =>
            defineOutfit({
                ...{ name, look: 'Silk.', follows },
                pieces: { [`${name}Coat`]: piece('Coat', 'torso') },
            });
        const second = follow(tailors, 'second');
        const third = follow(second, 'third');
        const grow = (from: number) => growBase({ stats: tailors.stats }, from).stats;
        expect(second.stats).toEqual(grow(HIGHER_LEVELS.from));
        expect(third.stats).toEqual(grow(THIRD_LEVELS.from));
        const [coat, later] = [second.items['secondCoat'], third.items['thirdCoat']];
        expect(later?.dropLevels).toEqual(THIRD_LEVELS);
        expect(getLowerBase(later ?? {})).toBe(coat);
        for (const one of [coat, later])
            expect((one?.drop ?? 0) > 0).toBe(hasDrops(one?.dropLevels ?? { from: 1 }));
    });

    it('can give something else than those before it, which goes on to those after it', () => {
        const pieces = (name: string) => ({ [`${name}Coat`]: piece('Coat', 'torso') });
        const firstStats = { evasion: 12, ferocity: 36 };
        const second = defineOutfit({
            ...{ name: 'second', look: 'Silk.', follows: tailors, firstStats },
            pieces: pieces('second'),
        });
        const third = defineOutfit({
            ...{ name: 'third', look: 'Silk.', follows: second },
            pieces: pieces('third'),
        });
        const grow = (from: number) => growBase({ stats: firstStats }, from).stats;
        expect(second.stats).toEqual(grow(HIGHER_LEVELS.from));
        expect(third.stats).toEqual(grow(THIRD_LEVELS.from));
    });

    it('has one piece for each slot', () => {
        expect(() =>
            defineOutfit({
                name: 'Twin',
                look: '',
                stats: {},
                pieces: { one: piece('One', 'hands'), two: piece('Two', 'hands') },
            }),
        ).toThrow('Twin has two pieces for hands');
    });
});

describe('the outfits', () => {
    it.each(Object.entries(outfits))('%s add up to their stats on both bodies', (_, outfit) => {
        const [torso, hands, legs, back] = ['torso', 'hands', 'legs', 'back'].map((slot) =>
            pieceFor(outfit, slot),
        );
        expectClose(addUp(torso!, hands!, legs!), outfit.stats);
        expectClose(addUp(torso!, hands!, back!), outfit.stats);
        expect(pieceFor(outfit, 'feet').stats).toEqual({ movementSpeed: FEET_SPEED });
        expect(pieceFor(outfit, 'hooves').stats).toEqual({ movementSpeed: FEET_SPEED });
        for (const kind of outfit.kinds) expect(items[kind as keyof typeof items]).toBeDefined();
    });
});

it('has a hat in every outfit', () => {
    for (const outfit of Object.values(outfits))
        expect(pieceFor(outfit, 'head'), outfit.name).toBeDefined();
});

describe('feet and hooves', () => {
    const slotOf = (slots: readonly SlotDef[], name: string) =>
        slots.find((slot) => slot.name === name)!;
    const feet = slotOf(humanBody.slots, 'feet');
    const hooves = [
        slotOf(cervitaurBody.slots, 'frontHooves'),
        slotOf(cervitaurBody.slots, 'hindHooves'),
    ];

    it('has two hoof slots of one kind and name', () => {
        expect(hooves.map(({ label, takes }) => [label, takes])).toEqual([
            ['Hooves', 'hooves'],
            ['Hooves', 'hooves'],
        ]);
    });

    it.each(Object.entries(outfits))(
        '%s: shoes on feet, and hoof pieces on hooves',
        (_, outfit) => {
            const shoes = pieceFor(outfit, 'feet');
            const hoofPiece = pieceFor(outfit, 'hooves');
            expect(fitsSlot(shoes, feet)).toBe(true);
            expect(fitsSlot(hoofPiece, feet)).toBe(false);
            for (const hoof of hooves) {
                expect(fitsSlot(hoofPiece, hoof)).toBe(true);
                expect(fitsSlot(shoes, hoof)).toBe(false);
            }
        },
    );

    it('takes what isn’t a piece of an outfit on either', () => {
        for (const def of [items.softBoots, items.staticSneakers])
            for (const slot of [feet, ...hooves]) expect(fitsSlot(def, slot)).toBe(true);
    });
});

describe('the base stats of clothes', () => {
    const clothes = Object.entries<ItemDef>(items).filter(
        ([, { weapon, wornOn }]) => !weapon && wornOn.length > 0,
    );

    it.each(clothes)('of %s are its main one, and another at most', (_, def) => {
        const { wornOn, stats = {} } = def;
        const isForFeet = [wornOn]
            .flat()
            .some((slot) => slot === 'feet' || slot === 'hooves' || slot === 'talons');
        const { main, others } = listBaseStats(content, def);
        expect(others).toEqual([]);
        expect(Object.keys(stats).length).toBeGreaterThan(0);
        const names = isForFeet ? ['Move Speed'] : ['Armor', 'Evasion', 'Barrier'];
        expect(names).toContain(main?.name);
    });
});
