import { readFileSync } from 'node:fs';
import { isRecord } from '../src/net/messageChecks.ts';
import type { Standing } from './soundStandings.ts';
import { findStandingProblem } from './soundStandings.ts';

// What `docs/boughtSounds.json` says about every sound that was bought.

export type BoughtSound = {
    file: string;
    maker: string;
    page: string;
    id: string;
    /** Whether its credit came out of `ALLOWANCE`, rather than from a yes of the user. */
    allowance?: true;
} & Standing;
export type BoughtSounds = Readonly<Record<string, BoughtSound>>;

/** Credits that the lead developer may spend without asking (the user, 2026-12-29). */
export const ALLOWANCE = 1000;

/** How many of them are left. A new sound costs one. */
export const countCreditsLeft = (bought: BoughtSounds): number =>
    ALLOWANCE - Object.values(bought).filter(({ allowance }) => allowance).length;

/** What is wrong with a sound, if anything. */
function findProblem(sound: unknown): string | undefined {
    if (!isRecord(sound)) return 'is not a sound';
    const { allowance } = sound;
    if (allowance !== undefined && allowance !== true) return 'has an allowance that is not true';
    return findStandingProblem(sound);
}

/** Makes sure that each sound is in one place only, as the file is written by hand. */
export function toBoughtSounds(value: unknown): BoughtSounds {
    if (!isRecord(value)) throw new Error('The bought sounds are not a list by name');
    for (const [name, sound] of Object.entries(value)) {
        const problem = findProblem(sound);
        if (problem !== undefined) throw new Error(`${name} ${problem}`);
    }
    return value as BoughtSounds;
}

export const readBoughtSounds = (): BoughtSounds =>
    toBoughtSounds(
        JSON.parse(readFileSync(new URL('../docs/boughtSounds.json', import.meta.url), 'utf8')),
    );
