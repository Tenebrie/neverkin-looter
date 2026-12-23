import type { TradeTable } from '../sim/api.ts';

/**
 * What items are worth in scrap, and who deals in them, a first guess to tune in play. What a rift drops for
 * one player sells for a few hundred. Worth grows with item level along the curve of
 * `docs/progression.md`, and a shop asks for that many times its `markup`.
 */
export const tradeTable = {
    worth: { common: 4, magic: 12, rare: 40, legendary: 120 },
    shops: {
        partsDealer: {
            name: 'Salvaged parts',
            stock: {
                sells: ({ weapon }) => weapon !== undefined,
                count: 5,
                rarities: { common: 35, magic: 50, rare: 15, legendary: 0 },
                markup: 4,
            },
        },
        gardener: {
            name: 'Homegrown clothes',
            stock: {
                sells: ({ weapon }) => weapon === undefined,
                count: 8,
                rarities: { common: 35, magic: 50, rare: 15, legendary: 0 },
                markup: 4,
            },
        },
        curioDealer: {
            name: 'Curiosities',
            stock: {
                sells: () => true,
                count: 3,
                rarities: { common: 0, magic: 0, rare: 80, legendary: 20 },
                markup: 8,
            },
        },
        /** Takes bets. At this price one could buy a rare instead, and know which. */
        gambler: {
            name: 'Place your bets',
            bets: {
                rarities: { common: 0, magic: 75, rare: 21, legendary: 4 },
                unique: 1 / 300,
                markup: 40,
                names: {
                    ...{ head: 'Hat', torso: 'Top', waist: 'Belt', hands: 'Gloves', legs: 'Skirt' },
                    ...{ back: 'Saddlebags', feet: 'Boots', hooves: 'Hoof Covers' },
                },
            },
        },
        /** Takes anything off one's hands, and has only that. */
        bartender: { name: 'Behind the bar', stock: null },
    },
} satisfies TradeTable;

export type ShopName = keyof typeof tradeTable.shops;
