import { isRecord } from '../src/net/messageChecks.ts';
import type { SpareSound } from '../src/soundLibrary/soundPile.ts';

// Where a sound stands, whether it was bought or made: in use, on the pile, or rejected.

/** A sound is in use, unless it says that it was put aside, or that the user has said no to it. */
export type Standing =
    | { pile?: never; rejected?: never }
    /** The cue that it is meant for, and why it doesn't fit there. Its raw file is in `sounds/pile`. */
    | { pile: { cue: string; why: string }; rejected?: never }
    /** Why. Its raw file is in `sounds/rejected`. */
    | { rejected: string; pile?: never };

export const isSaid = (value: unknown): value is string =>
    typeof value === 'string' && value !== '';

/** What is wrong with where a sound stands, if anything. */
export function findStandingProblem(sound: Record<string, unknown>): string | undefined {
    const { pile, rejected } = sound;
    if (pile !== undefined && rejected !== undefined) return 'is on the pile and rejected';
    if (rejected !== undefined && !isSaid(rejected)) return 'is rejected without a reason';
    if (pile === undefined) return undefined;
    const isWhole = isRecord(pile) && isSaid(pile.cue) && isSaid(pile.why);
    return isWhole ? undefined : 'is on the pile without its cue or the reason';
}

type Standings = Readonly<Record<string, Standing>>;

/** The sounds that the game uses. */
export const listInUse = (sounds: Standings): string[] =>
    Object.entries(sounds).flatMap(([sound, { pile, rejected }]) =>
        pile === undefined && rejected === undefined ? [sound] : [],
    );

/** The sounds that were put aside. */
export const listPile = (sounds: Standings): SpareSound[] =>
    Object.entries(sounds).flatMap(([sound, { pile }]) => (pile ? [{ sound, ...pile }] : []));
