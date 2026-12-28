import type { ItemDef, TradeTable } from '../sim/api.ts';
import { isUnique } from '../sim/api.ts';
import { outfits } from './allOutfits.ts';

/** Whether something is a piece of these outfits, or one of these besides, as the first outfits have no belts. */
const belongsTo =
    (worn: readonly { kinds: readonly string[] }[], ...others: readonly string[]) =>
    (_def: ItemDef, kind: string): boolean =>
        worn.some(({ kinds }) => kinds.includes(kind)) || others.includes(kind);

const PATCHWORK: readonly string[] = ['quiltedVest', 'patchworkSkirt', 'workGloves', 'softBoots'];

/**
 * What items are worth in scrap, and who deals in them, a first guess to tune in play. What a rift drops for
 * one player sells for a few hundred. Worth grows with item level along the curve of
 * `docs/progression.md`, see `getItemWorth`, and a shop asks for that many times its `markup`.
 */
export const tradeTable = {
    worth: { base: 4, affix: { worst: 1.46, average: 1.76, best: 2.25 }, unique: 15 },
    early: 2,
    shops: {
        partsDealer: {
            name: 'Salvaged parts',
            wish: 'You can never have too many pockets. Or an aerial.',
            loves: belongsTo(
                [outfits.lineworkersOutfit, outfits.weldersOutfit, outfits.tidewardensOutfit],
                ...['copperAntenna', 'emitterBelt'],
            ),
            stock: {
                sells: ({ weapon }) => weapon !== undefined,
                count: 18,
                rarities: { common: 35, magic: 50, rare: 15, legendary: 0 },
                markup: 4,
                dressedUp: {
                    count: 24,
                    rarities: { common: 0, magic: 55, rare: 40, legendary: 5 },
                },
            },
        },
        gardener: {
            name: 'Homegrown clothes',
            wish: 'I’ve never been to a ball. The tomatoes keep asking.',
            loves: belongsTo(
                [outfits.galaOutfit, outfits.stargazersOutfit],
                'sporeCrown',
                'ropeBelt',
            ),
            stock: {
                sells: ({ weapon }) => weapon === undefined,
                count: 16,
                rarities: { common: 35, magic: 50, rare: 15, legendary: 0 },
                markup: 4,
                dressedUp: {
                    count: 20,
                    rarities: { common: 0, magic: 55, rare: 40, legendary: 5 },
                },
            },
        },
        curioDealer: {
            name: 'Curiosities',
            wish: 'Bring me patches, or something there’s only one of',
            loves: (def, kind) => isUnique(def) || PATCHWORK.includes(kind),
            stock: {
                sells: () => true,
                count: 6,
                rarities: { common: 0, magic: 0, rare: 80, legendary: 20 },
                markup: 8,
                dressedUp: {
                    count: 10,
                    rarities: { common: 0, magic: 0, rare: 60, legendary: 40 },
                },
            },
        },
        /** Takes bets. At this price one could buy a rare instead, and know which. */
        gambler: {
            name: 'Place your bets',
            wish: 'I dress for a quick exit. No reason.',
            loves: belongsTo(
                [outfits.couriersOutfit, outfits.stormchasersOutfit],
                'pointedHat',
                'kindlingPouch',
            ),
            bets: {
                rarities: { common: 0, magic: 75, rare: 21, legendary: 4 },
                unique: 1 / 300,
                dressedUp: {
                    rarities: { common: 0, magic: 66, rare: 27, legendary: 7 },
                    unique: 1 / 200,
                },
                markup: 40,
                names: {
                    ...{ head: 'Hat', torso: 'Top', waist: 'Belt', hands: 'Gloves', legs: 'Skirt' },
                    ...{ back: 'Saddlebags', feet: 'Boots', hooves: 'Hoof Covers' },
                },
            },
        },
        /** Takes anything off one's hands, and has only that. What they love to wear helps every shop. */
        bartender: {
            name: 'Behind the bar',
            wish: 'One day I’ll go to sea. I’d need the boots for it.',
            loves: belongsTo(
                [outfits.dredgersOutfit, outfits.diversOutfit],
                'pointedHat',
                'thermos',
            ),
            stock: null,
            // For trying them out. They won't stay there. What a rift drops sells for a few hundred early on, and for
            // about a thousand at level 10.
            supplies: {
                ...{ windingKey: 40, mirroredWindingKey: 40, chaoticWindingKey: 60 },
                ...{ whiteThread: 80, blueThread: 100, yellowThread: 150, orangeThread: 250 },
                ...{ elevatorButton: 200, snowGlobe: 400, spiritLevel: 1000 },
            },
        },
    },
    fashion: { favouriteBonus: 5, floor: { shop: 'bartender', penalty: 5 } },
} satisfies TradeTable;

export type ShopName = keyof typeof tradeTable.shops;
