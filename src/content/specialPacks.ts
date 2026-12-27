import type { Rng } from '../sim/api.ts';
import { getNextFloat } from '../sim/api.ts';
import type { Pack } from './monsterPacks.ts';
import { addEasyPack, createMagicPack, createMixedPack, createRarePack } from './monsterPacks.ts';
import { shuffle } from './randomPicks.ts';
import type { Cast } from './riftCasts.ts';
import { leaveOutSwarm } from './riftCasts.ts';

// How many rares a rift has, as the user wants it since 2026-12-26: none in the first, now and then one in the
// second, and all of them from level 10 on. In between it grows evenly.

/** How many places a rift has for a rare. */
export const SPECIAL_PLACES = 3;
const ALL_FROM = 10;
/** How likely a magic pack is where a rare is left out, in the first rift. An ordinary one is there otherwise. */
const MAGIC_AT_FIRST = 0.25;
/** How many of the places for magic packs have one in the first rift. All do once all rares are there. */
const MAGIC_PLACES_AT_FIRST = 0.5;

/** How far a level is from the first to the one that has all rares, from 0 to 1. */
const getProgress = (level: number) => Math.min(1, Math.max(0, (level - 1) / (ALL_FROM - 1)));

/** Rounds up or down, so that it is right on average. */
const roundByChance = (rng: Rng, amount: number): number =>
    Math.floor(amount) + Number(getNextFloat(rng) < amount % 1);

/** How many rares a rift of this level has on average. Each has this many, rounded up or down. */
export const getAverageRares = (level: number): number => SPECIAL_PLACES * getProgress(level);

/** Who is in the places for rares this time, in any order. */
export function rollSpecialPacks(rng: Rng, cast: Cast, level: number): Pack[] {
    const rares = roundByChance(rng, getAverageRares(level));
    const magicChance = MAGIC_AT_FIRST + (1 - MAGIC_AT_FIRST) * getProgress(level);
    const packs = Array.from({ length: SPECIAL_PLACES }, (_, index) => {
        if (index < rares) return createRarePack(rng, cast);
        if (getNextFloat(rng) < magicChance) return createMagicPack(rng, cast);
        // One unit more, as a rare is as much to kill as several.
        return addEasyPack(rng, leaveOutSwarm(cast), createMixedPack(rng, cast));
    });
    return shuffle(rng, packs);
}

/**
 * Who is in so many places for magic packs this time, in any order. The user wants about three packs in the first rift
 * (2026-12-26), with those that are in the places for rares. Mixed packs are in the others.
 */
export function rollMagicPacks(rng: Rng, cast: Cast, level: number, places: number): Pack[] {
    const share = MAGIC_PLACES_AT_FIRST + (1 - MAGIC_PLACES_AT_FIRST) * getProgress(level);
    const magic = roundByChance(rng, places * share);
    const packs = Array.from({ length: places }, (_, index) =>
        index < magic ? createMagicPack(rng, cast) : createMixedPack(rng, cast),
    );
    return shuffle(rng, packs);
}
