import type { CollectionDef, Reward } from '../sim/api.ts';
import { getPowerFactor } from '../sim/api.ts';
import { outfits } from './allOutfits.ts';
import { FIRST_LEVELS, HIGHER_LEVELS } from './defineHigherBase.ts';
import type { Outfit } from './defineOutfit.ts';
import { riftLevels } from './riftLevels.ts';

const scrap = (amount: number): Reward => ({ type: 'scrap', amount });

/** An outfit that drops nowhere yet has no place among those to collect. */
const isDropping = ({ items }: Outfit<string>) =>
    Object.values(items).some(({ drop = 0 }) => drop > 0);

/** A placeholder, the same for each so far. Nearly twice what a legendary one of level 10 sells for. */
const UNIQUE = [scrap(400)];

/**
 * What there is to collect, and what handing it in gives, see `docs/collection.md`. All rewards are placeholders
 * to change here.
 */
export const collectionTable: CollectionDef = {
    tiers: [
        { ...FIRST_LEVELS, body: [scrap(100)], outfit: [scrap(300)] },
        { ...HIGHER_LEVELS, to: riftLevels.highest, body: [scrap(250)], outfit: [scrap(750)] },
    ],
    outfits: Object.fromEntries(Object.entries(outfits).filter(([, one]) => isDropping(one))),
    // One and a half times what a common one of the same level sells for, and less than most magic ones.
    piece: (level) => [scrap(Math.round(6 * getPowerFactor(level)))],
    uniques: {
        shatterglassGauntlets: UNIQUE,
        kindlingPouch: UNIQUE,
        staticSneakers: UNIQUE,
        bloodletterCleaver: UNIQUE,
        overlock: UNIQUE,
        theFence: UNIQUE,
        thermos: UNIQUE,
        capacitorVest: UNIQUE,
        shelfDefense: UNIQUE,
        highHorse: UNIQUE,
        honseMask: UNIQUE,
        sporeCrown: UNIQUE,
        copperAntenna: UNIQUE,
    },
};
