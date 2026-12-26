import type { Rng } from '../sim/api.ts';
import { getNextFloat } from '../sim/api.ts';
import type { Pack } from './monsterPacks.ts';
import {
    createEasyPack,
    createMagicPack,
    createMixedPack,
    createRarePack,
} from './monsterPacks.ts';
import { shuffle } from './randomPicks.ts';
import type { Cast } from './riftCasts.ts';

// How many rares a rift has, as the user wants it since 2026-12-26: none in the first, now and then one in the
// second, and all of them from level 10 on. In between it grows evenly.

/** How many places a rift has for a rare. */
export const SPECIAL_PLACES = 3;
const ALL_FROM = 10;
/** How likely a magic pack is where a rare is left out, in the first rift. An ordinary one is there otherwise. */
const MAGIC_AT_FIRST = 0.25;

/** How far a level is from the first to the one that has all rares, from 0 to 1. */
const getProgress = (level: number) => Math.min(1, Math.max(0, (level - 1) / (ALL_FROM - 1)));

/** How many rares a rift of this level has on average. Each has this many, rounded up or down. */
export const getAverageRares = (level: number): number => SPECIAL_PLACES * getProgress(level);

/** Who is in the places for rares this time, in any order. */
export function rollSpecialPacks(rng: Rng, cast: Cast, level: number): Pack[] {
    const average = getAverageRares(level);
    const rares = Math.floor(average) + Number(getNextFloat(rng) < average % 1);
    const magicChance = MAGIC_AT_FIRST + (1 - MAGIC_AT_FIRST) * getProgress(level);
    const packs = Array.from({ length: SPECIAL_PLACES }, (_, index) => {
        if (index < rares) return createRarePack(rng, cast);
        if (getNextFloat(rng) < magicChance) return createMagicPack(rng, cast);
        // One unit more, as a rare is as much to kill as several.
        return [...createMixedPack(rng, cast), ...createEasyPack(rng, cast)];
    });
    return shuffle(rng, packs);
}
