import type { BuffDef } from '../sim/api.ts';

// How much whatever players are warned of may hurt, which is a lot: whoever stands in it should gasp, and whoever gets out
// feel clever. All amounts are points at level 1, where a typical player has `TYPICAL_HEALTH`, so 40 takes 40%.
// `warnedAttacks.test.ts` plays every attack and holds it to this, by how long it really warns.

/** The shortest warning that anyone can walk away from, in seconds, and what it takes. */
const LEAST = { seconds: 0.8, damage: 100 / 3 };
/** What each second more adds. */
const PER_SECOND = 100 / 3;
/** The most that a single hit takes. That of a boss leaves something even on Hard, which multiplies it. */
export const MOST_AT_ONCE = { usual: 50, ofBoss: 70 } as const;
/** The most that several take together which can all hit someone who just stands there. */
export const MOST_TOGETHER = 90;
/**
 * A monster that is busy for less than this with an attack, in seconds, does it in passing: it comes again and again, and
 * leaves no opening. So it takes a part of what its warning allows.
 */
export const LEAST_OPENING = 1.5;
export const IN_PASSING = 0.5;

interface Warning {
    /** Only what bosses do goes on growing with a longer warning. */
    ofBoss?: boolean;
    /** Its user is busy with it for less than `LEAST_OPENING`. */
    inPassing?: boolean;
    /** How many of the same kind can hit someone who just stands there. */
    times?: number;
}

/** What an attack deals that warns for so many seconds, for its `values`. The longer the warning, the more. */
export function getWarnedDamage(
    seconds: number,
    { ofBoss = false, inPassing = false, times = 1 }: Warning = {},
): number {
    if (seconds < LEAST.seconds)
        throw new Error(`Nobody can get away within ${seconds} s, so it is no warning`);
    const fair = LEAST.damage + (seconds - LEAST.seconds) * PER_SECOND;
    const most = MOST_AT_ONCE[ofBoss ? 'ofBoss' : 'usual'];
    const share = inPassing ? IN_PASSING : 1;
    return Math.round(Math.min(fair * share, most * share, MOST_TOGETHER / times));
}

/** The first rift where warned attacks take all that they should, and what they take of it in the very first. */
const FULL_FROM = 4;
const AT_FIRST = 0.45;

/** On everyone in the first rifts, for players who have never seen a warning: a stack for each level below `FULL_FROM`. */
export const goingEasy: BuffDef = {
    maxStacks: FULL_FROM - 1,
    warnedDealt: AT_FIRST ** (1 / (FULL_FROM - 1)),
    passesOn: true,
};

/** How many stacks of it everyone in a rift of this level has. */
export const countGoingEasy = (level: number): number => Math.max(0, FULL_FROM - level);
