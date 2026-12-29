import { readFileSync } from 'node:fs';
import { isRecord } from '../src/net/messageChecks.ts';
import type { SpareSound } from '../src/soundLibrary/soundPile.ts';

// What `docs/boughtSounds.json` says about every sound that was bought.

/** A sound is in use, unless it says that it was put aside, or that the user has said no to it. */
type Standing =
    | { pile?: never; rejected?: never }
    /** The cue that it was bought for, and why it doesn't fit there. Its raw file is in `sounds/pile`. */
    | { pile: { cue: string; why: string }; rejected?: never }
    /** Why. Its raw file is in `sounds/rejected`. */
    | { rejected: string; pile?: never };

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

const isSaid = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** What is wrong with where a sound stands, if anything. */
function findProblem(sound: unknown): string | undefined {
    if (!isRecord(sound)) return 'is not a sound';
    const { pile, rejected, allowance } = sound;
    if (allowance !== undefined && allowance !== true) return 'has an allowance that is not true';
    if (pile !== undefined && rejected !== undefined) return 'is on the pile and rejected';
    if (rejected !== undefined && !isSaid(rejected)) return 'is rejected without a reason';
    if (pile === undefined) return undefined;
    const isWhole = isRecord(pile) && isSaid(pile.cue) && isSaid(pile.why);
    return isWhole ? undefined : 'is on the pile without its cue or the reason';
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

/** The sounds that the game uses. */
export const listInUse = (bought: BoughtSounds): string[] =>
    Object.entries(bought).flatMap(([sound, { pile, rejected }]) =>
        pile === undefined && rejected === undefined ? [sound] : [],
    );

/** The sounds that were put aside. */
export const listPile = (bought: BoughtSounds): SpareSound[] =>
    Object.entries(bought).flatMap(([sound, { pile }]) => (pile ? [{ sound, ...pile }] : []));
