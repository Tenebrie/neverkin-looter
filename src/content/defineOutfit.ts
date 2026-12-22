import type { ItemDef, StatLine, StatName, WornModel } from '../sim/api.ts';
import { FLAT_STATS } from '../sim/api.ts';
import type { Wearable } from './defineItem.ts';
import type { BaseStatLine } from './glossary.ts';
import { patchworkSkirt } from './items/patchworkSkirt.ts';
import { quiltedVest } from './items/quiltedVest.ts';
import { saddlebags } from './items/saddlebags.ts';
import { softBoots } from './items/softBoots.ts';
import { workGloves } from './items/workGloves.ts';

// Base items come in outfits, see `docs/outfits.md`: pieces with one name, one look and one leaning
// of stats. Wearing several gives nothing extra.

type PieceSlot = 'torso' | 'hands' | 'legs' | 'back' | 'feet' | 'hooves';

/** One piece of an outfit. */
interface PieceDef {
    /** After the outfit's name, such as `Waistcoat`. */
    name: string;
    wornOn: PieceSlot;
    /** What it shows, as in `ItemDef.image`. The outfit's look goes before it when it is drawn. */
    alt: string;
    /** What it looks like on whoever wears it, as in `ItemDef.wornModel`. */
    wornModel?: WornModel;
    /** An SVG path, as in `ItemDef.icon`, if not the usual one for its slot. */
    icon?: string;
    /** Its kept picture, as `npm run images -- --keep` prints it. */
    picture?: { style: string; seed: number; size?: number };
}

interface OutfitDef<Kind extends string> {
    /** Before the name of every piece, such as `Bartender’s`. */
    name: string;
    /** What the whole outfit looks like, so that its pictures match. */
    look: string;
    /** What all of its pieces for one body add up to. */
    stats: BaseStatLine;
    pieces: Readonly<Record<Kind, PieceDef>>;
}

export interface Outfit<Kind extends string> extends OutfitDef<Kind> {
    items: Readonly<Record<Kind, ItemDef & { wornOn: Wearable }>>;
    /** Its pieces, in the order they are defined. */
    kinds: readonly Kind[];
}

/**
 * The share of an outfit's stats that each slot gives. The back of those with four legs, such as
 * cervitaurs, gives as much as the legs of those with two.
 */
export const OUTFIT_SHARES = { torso: 0.45, legs: 0.35, hands: 0.2 } as const;

/**
 * What feet and hooves give, whatever the outfit, and nothing else. Each hoof piece gives as much as
 * shoes, so that two pairs of hooves give twice as much: that is part of having four.
 */
export const FEET_SPEED = 0.1;
export const HOOF_SPEED = FEET_SPEED;

const SHAPES: Record<PieceSlot, readonly string[]> = {
    torso: ['##', '##', '##'],
    hands: ['##', '##'],
    legs: ['##', '##', '##'],
    back: ['###', '###'],
    feet: ['##', '##'],
    hooves: ['##', '##'],
};

// Until they have their own.
const ICONS: Record<PieceSlot, string> = {
    torso: quiltedVest.icon,
    hands: workGloves.icon,
    legs: patchworkSkirt.icon,
    back: saddlebags.icon,
    feet: softBoots.icon,
    hooves: softBoots.icon,
};

/** How many of a stat make one step: whole points, tenths of regeneration, hundredths of shares. */
const getStepsPerOne = (stat: StatName): number => {
    if (stat === 'regeneration') return 10;
    return FLAT_STATS.has(stat) || stat.endsWith('Resistance') ? 1 : 100;
};

/**
 * Shares a stat line out between torso, legs and hands in whole steps, so that the three add up to
 * it exactly. Steps left over go to the largest remainders, the earlier slot first in a tie.
 */
function shareStats(stats: StatLine): Record<keyof typeof OUTFIT_SHARES, Record<string, number>> {
    const slots = Object.keys(OUTFIT_SHARES) as (keyof typeof OUTFIT_SHARES)[];
    const shared = { torso: {}, legs: {}, hands: {} } as Record<
        keyof typeof OUTFIT_SHARES,
        Record<string, number>
    >;
    for (const [stat, value] of Object.entries(stats) as [StatName, number][]) {
        const perOne = getStepsPerOne(stat);
        const steps = Math.round(value * perOne);
        // Rounded a little, so that ties stay ties despite floating point.
        const exact = slots.map((slot) => Math.round(steps * OUTFIT_SHARES[slot] * 1e6) / 1e6);
        const given = exact.map(Math.floor);
        const byRemainder = slots
            .map((_, index) => index)
            .sort((a, b) => exact[b]! - given[b]! - (exact[a]! - given[a]!) || a - b);
        let left = steps - given.reduce((sum, one) => sum + one, 0);
        for (const index of byRemainder) if (left-- > 0) given[index]! += 1;
        slots.forEach((slot, index) => {
            if (given[index] !== 0) shared[slot][stat] = given[index]! / perOne;
        });
    }
    return shared;
}

/** Defines an outfit, and so its pieces as items. */
export function defineOutfit<Kind extends string>(def: OutfitDef<Kind>): Outfit<Kind> {
    const kinds = Object.keys(def.pieces) as Kind[];
    const slots = kinds.map((kind) => def.pieces[kind].wornOn);
    const twice = slots.find((slot, index) => slots.indexOf(slot) !== index);
    if (twice) throw new Error(`${def.name} has two pieces for ${twice}`);
    const shared = shareStats(def.stats);
    const statsOf = (slot: PieceSlot): StatLine => {
        if (slot === 'feet' || slot === 'hooves') return { movementSpeed: FEET_SPEED };
        return shared[slot === 'back' ? 'legs' : slot];
    };
    const items = Object.fromEntries(
        kinds.map((kind) => {
            const {
                name,
                wornOn,
                alt,
                icon = ICONS[wornOn],
                picture,
                wornModel,
            } = def.pieces[kind];
            const item: ItemDef & { wornOn: Wearable } = {
                name: `${def.name} ${name}`,
                wornOn,
                shape: SHAPES[wornOn],
                icon,
                image: { alt, look: def.look, ...picture },
                stats: statsOf(wornOn),
                drop: 1,
                ...(wornModel && { wornModel }),
            };
            return [kind, item];
        }),
    ) as Record<Kind, ItemDef & { wornOn: Wearable }>;
    return { ...def, items, kinds };
}

type KindOf<Outfits> = {
    [Name in keyof Outfits]: Outfits[Name] extends Outfit<infer Kind> ? Kind : never;
}[keyof Outfits];

/** Every piece of these outfits, as items. */
export function getOutfitItems<Outfits extends Record<string, Outfit<string>>>(
    outfits: Outfits,
): Record<KindOf<Outfits>, ItemDef & { wornOn: Wearable }> {
    const all: Record<string, ItemDef & { wornOn: Wearable }> = {};
    for (const { items } of Object.values(outfits)) Object.assign(all, items);
    return all;
}
