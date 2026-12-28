import type { ItemDef, StatLine, StatName, WornModel } from '../sim/api.ts';
import { FLAT_STATS } from '../sim/api.ts';
import type { Wearable } from './defineItem.ts';
import { FIRST_LEVELS, growBase, HIGHER_LEVELS, setLowerBase } from './defineHigherBase.ts';
import { FEET_SPEED } from './feetSpeed.ts';
import type { BaseStatLine } from './glossary.ts';
import { patchworkSkirt } from './items/patchworkSkirt.ts';
import { pointedHat } from './items/pointedHat.ts';
import { quiltedVest } from './items/quiltedVest.ts';
import { ropeBelt } from './items/ropeBelt.ts';
import { saddlebags } from './items/saddlebags.ts';
import { softBoots } from './items/softBoots.ts';
import { workGloves } from './items/workGloves.ts';

// Base items come in outfits, see `docs/outfits.md`: pieces with one name, one look and one leaning
// of stats. Wearing several gives nothing extra.

type PieceSlot = 'torso' | 'hands' | 'legs' | 'back' | 'feet' | 'hooves' | 'head' | 'waist';

/** One piece of an outfit. */
interface PieceDef {
    /** After the outfit's name, such as `Waistcoat`. */
    name: string;
    wornOn: PieceSlot;
    /** What it shows, as in `ItemDef.image`. The outfit's look goes before it when it is drawn. */
    alt: string;
    /** Instead of the outfit's look, where that would put its cloth into a picture that has none. */
    look?: string;
    /** What it looks like on whoever wears it, as in `ItemDef.wornModel`. */
    wornModel?: WornModel;
    /** If not the usual one for its slot. */
    icon?: ItemDef['icon'];
    /** Its kept picture, as `npm run images -- --keep` prints it. */
    picture?: Pick<NonNullable<ItemDef['image']>, 'style' | 'seed' | 'size'>;
}

interface OutfitLook<Kind extends string> {
    /** Before the name of every piece, such as `Bartender’s`. */
    name: string;
    /** What the whole outfit looks like, so that its pictures match. */
    look: string;
    pieces: Readonly<Record<Kind, PieceDef>>;
}

/** Clothes give no power, which comes from the class and its weapon, or nobody would wear any others. */
type ClothesStats = Omit<BaseStatLine, 'attackDamage' | 'spellPower'>;

interface WithStats {
    /**
     * What its torso, hands and legs or back add up to: a main stat and another at most. A hat and a belt come
     * on top, see `OUTFIT_SHARES`, and feet and hooves have their own.
     */
    stats: ClothesStats;
}

/** An outfit of the first levels, or one that takes over from another and gives what that does, grown. */
type OutfitDef<Kind extends string> = OutfitLook<Kind> & (WithStats | { follows: Outfit<string> });

export interface Outfit<Kind extends string> extends OutfitLook<Kind>, WithStats {
    items: Readonly<Record<Kind, ItemDef & { wornOn: Wearable }>>;
    /** Its pieces, in the order they are defined. */
    kinds: readonly Kind[];
}

/**
 * The share of an outfit's stats that each slot gives. The back of those with four legs, such as
 * cervitaurs, gives as much as the legs of those with two. Hats and belts are more than the whole, as they came
 * later than the rest.
 */
export const OUTFIT_SHARES = {
    torso: 0.45,
    legs: 0.35,
    hands: 0.2,
    head: 0.2,
    waist: 0.15,
} as const;
type SharingSlot = keyof typeof OUTFIT_SHARES;
/** Those that add up to the whole outfit. */
const WHOLE = ['torso', 'legs', 'hands'] as const satisfies SharingSlot[];

const SHAPES: Record<PieceSlot, readonly string[]> = {
    torso: ['##', '##', '##'],
    hands: ['##', '##'],
    legs: ['##', '##', '##'],
    back: ['###', '###'],
    feet: ['##', '##'],
    hooves: ['##', '##'],
    head: ['##', '##'],
    waist: ['###'],
};

// Until they have their own.
const ICONS: Record<PieceSlot, string> = {
    torso: quiltedVest.icon,
    hands: workGloves.icon,
    legs: patchworkSkirt.icon,
    back: saddlebags.icon,
    feet: softBoots.icon,
    hooves: softBoots.icon,
    head: pointedHat.icon,
    waist: ropeBelt.icon,
};

/** How many of a stat make one step: whole points, tenths of health recovery, hundredths of shares. */
const getStepsPerOne = (stat: StatName): number => {
    if (stat === 'naturalHealthRecovery') return 10;
    return FLAT_STATS.has(stat) || stat.endsWith('Resistance') ? 1 : 100;
};

/**
 * Shares a stat line out between torso, legs and hands in whole steps, so that the three add up to
 * it exactly. Steps left over go to the largest remainders, the earlier slot first in a tie.
 */
function shareStats(stats: StatLine): Record<SharingSlot, Record<string, number>> {
    const slots = WHOLE;
    const shared: Record<SharingSlot, Record<string, number>> = {
        ...{ torso: {}, legs: {}, hands: {}, head: {}, waist: {} },
    };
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
        for (const slot of ['head', 'waist'] as const) {
            const extra = Math.round(steps * OUTFIT_SHARES[slot]);
            if (extra !== 0) shared[slot][stat] = extra / perOne;
        }
    }
    return shared;
}

/** Defines an outfit, and so its pieces as items. */
export function defineOutfit<Kind extends string>(def: OutfitDef<Kind>): Outfit<Kind> {
    const kinds = Object.keys(def.pieces) as Kind[];
    const slots = kinds.map((kind) => def.pieces[kind].wornOn);
    const twice = slots.find((slot, index) => slots.indexOf(slot) !== index);
    if (twice) throw new Error(`${def.name} has two pieces for ${twice}`);
    const follows = 'follows' in def ? def.follows : undefined;
    const first = 'follows' in def ? def.follows.stats : def.stats;
    const stats: ClothesStats = follows
        ? (growBase({ stats: first }, HIGHER_LEVELS.from).stats ?? {})
        : first;
    const shareOut = (whole: ClothesStats) => {
        const shared = shareStats(whole);
        return (slot: PieceSlot): StatLine => {
            if (slot === 'feet' || slot === 'hooves') return { movementSpeed: FEET_SPEED };
            return shared[slot === 'back' ? 'legs' : slot];
        };
    };
    const [statsOf, firstStatsOf] = [shareOut(stats), shareOut(first)];
    const items = Object.fromEntries(
        kinds.map((kind) => {
            const {
                name,
                wornOn,
                alt,
                icon = ICONS[wornOn],
                picture,
                wornModel,
                look = def.look,
            } = def.pieces[kind];
            const item: ItemDef & { wornOn: Wearable } = {
                name: `${def.name} ${name}`,
                wornOn,
                shape: SHAPES[wornOn],
                icon,
                image: { alt, look, ...picture },
                stats: statsOf(wornOn),
                drop: 1,
                dropLevels: follows ? HIGHER_LEVELS : FIRST_LEVELS,
                ...(wornModel && { wornModel }),
            };
            if (follows) {
                const lower = Object.values(follows.items).find((one) => one.wornOn === wornOn);
                setLowerBase(item, lower ?? { ...item, stats: firstStatsOf(wornOn) });
            }
            return [kind, item];
        }),
    ) as Record<Kind, ItemDef & { wornOn: Wearable }>;
    const { name, look, pieces } = def;
    return { name, look, pieces, stats, items, kinds };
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
