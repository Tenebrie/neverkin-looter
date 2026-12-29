import type { CueName } from '../client/sound/cues.ts';
import { SWING_LEAD } from '../client/sound/soundTriggers.ts';
import { findCell, findStrikeCue, listLandingCues } from '../client/sound/strikeCells.ts';
import type { CueCall } from '../client/sound/voices.ts';
import type { Landing } from '../sim/strikes.ts';
import type { LibraryCues } from './soundDraft.ts';

// What a sound is heard in, as in the game: with the swing before it, over and over, or in a fight.

/** What is set off at one moment, in seconds from the start. */
export interface Step<Calls = CueCall<string>[]> {
    at: number;
    calls: Calls;
}

export const SITUATIONS = ['once', 'miss', 'combo', 'flurry', 'crowd', 'critical'] as const;
export type Situation = (typeof SITUATIONS)[number];

/** From one strike of a combo to the next, in seconds. */
const COMBO_BEAT = 0.45;
const FLURRY = { perSecond: 8, seconds: 3 };
const CROWD = 8;

const ownCall = (cue: string, pan = 0, fade = 0): CueCall<string> => ({
    ...{ cue, importance: 'own', fade, pan },
});
const range = (count: number) => Array.from({ length: count }, (_, index) => index);

/** Around us, some a little further away. */
const spread = (cues: readonly string[]) =>
    range(CROWD).flatMap((index) =>
        cues.map((cue) => ownCall(cue, (index / (CROWD - 1)) * 1.2 - 0.6, -(index % 4))),
    );

/**
 * What a situation sets off for a cue. For a strike, everything else about it comes from the same
 * material. Undefined for those that only strikes have, such as a miss.
 */
export function planSituation(
    cues: LibraryCues,
    cue: string,
    situation: Situation,
): Step[] | undefined {
    const flurry = range(FLURRY.perSecond * FLURRY.seconds).map((beat) => beat / FLURRY.perSecond);
    const cell = findCell(cue);
    if (!cell) {
        if (situation === 'once') return [{ at: 0, calls: [ownCall(cue)] }];
        if (situation === 'crowd') return [{ at: 0, calls: spread([cue]) }];
        if (situation === 'flurry') return flurry.map((at) => ({ at, calls: [ownCall(cue)] }));
        return undefined;
    }
    const { moment, material } = cell;
    const lands = moment === 'swing' ? 'hit' : moment;
    const swing = (at: number): Step => ({
        at,
        calls: [ownCall(findStrikeCue(cues, { moment: 'swing', material }))],
    });
    const list = (how: Landing, isCritical = false) =>
        listLandingCues(cues, { lands: how, material }, isCritical);
    const land = (at: number, how: Landing, isCritical = false): Step => ({
        at: at + SWING_LEAD,
        calls: list(how, isCritical).map((one) => ownCall(one)),
    });
    switch (situation) {
        case 'once':
            return [swing(0), land(0, lands)];
        case 'miss':
            return [swing(0)];
        case 'combo':
            return range(3).flatMap((beat) => [
                swing(beat * COMBO_BEAT),
                land(beat * COMBO_BEAT, beat === 2 ? 'slam' : 'hit'),
            ]);
        case 'flurry':
            return flurry.flatMap((at) => [swing(at), land(at, lands)]);
        case 'crowd':
            return [swing(0), { at: SWING_LEAD, calls: spread(list(lands)) }];
        case 'critical':
            return [swing(0), land(0, lands, true)];
    }
}

/** How long the fight in the background goes on before it repeats, in seconds. */
export const FIGHT_SECONDS = 4;

/** What friends do in it: when, what, and where. */
const FIGHT: readonly (readonly [at: number, cue: CueName, pan: number])[] = [
    ...([
        [0, 'swing', -0.5],
        [0.09, 'hit', -0.5],
        [0.2, 'stepWood', 0.4],
        [0.35, 'magicSwing', 0.6],
        [0.5, 'hoofWood', -0.2],
        [0.55, 'hoofWood', -0.2],
        [0.6, 'hit', 0.5],
        [0.75, 'hoofHit', -0.4],
        [0.87, 'hoofHit', -0.4],
        [0.99, 'hoofHit', -0.4],
        [1.05, 'ratDeath', 0.2],
        [1.2, 'swing', 0.3],
        [1.29, 'critical', 0.3],
        [1.5, 'stepWood', 0.5],
        [1.6, 'shotSwing', -0.6],
        [1.75, 'hit', -0.1],
    ] as const),
    ...([
        [2, 'hoofWood', -0.3],
        [2.05, 'hoofWood', -0.3],
        [2.1, 'dodge', 0.4],
        [2.2, 'swing', -0.5],
        [2.29, 'hoofSlam', -0.5],
        [2.5, 'loot', 0.1],
        [2.6, 'magicSwing', 0.6],
        [2.8, 'hit', 0.6],
        [2.85, 'zap', 0.6],
        [3, 'swing', -0.2],
        [3.09, 'hit', -0.2],
        [3.2, 'hoofWood', -0.4],
        [3.25, 'hoofWood', -0.4],
        [3.3, 'ratDeath', -0.6],
        [3.45, 'shotSwing', 0.5],
        [3.6, 'hit', 0.2],
        [3.75, 'stepWood', 0.3],
    ] as const),
];

/** Friends who fight nearby, with every cue but these, so that they can be told apart from it. */
export const planFight = (cues: LibraryCues, without: ReadonlySet<string>): Step[] =>
    FIGHT.filter(([, cue]) => !without.has(cue) && (cues[cue]?.candidates.length ?? 0) > 0).map(
        ([at, cue, pan]) => ({ at, calls: [{ cue, importance: 'friend', fade: 0, pan }] }),
    );

/** The silence between two sounds that are compared, in seconds. */
const TURN_GAP = 0.25;

/** One sound right after the other. `getSeconds` says how long each is, if it can be played. */
export function planTurns(
    sounds: readonly string[],
    getSeconds: (sound: string) => number | undefined,
): Step<string>[] {
    let at = 0;
    return sounds.flatMap((sound) => {
        const seconds = getSeconds(sound);
        if (seconds === undefined) return [];
        const step = { at, calls: sound };
        at += seconds + TURN_GAP;
        return [step];
    });
}

/** Plays steps in time. */
export function createStepPlayer<Calls = CueCall<string>[]>(play: (calls: Calls) => void) {
    let timers: ReturnType<typeof setTimeout>[] = [];
    const stop = () => {
        for (const timer of timers) clearTimeout(timer);
        timers = [];
    };
    const start = (steps: readonly Step<Calls>[]) => {
        stop();
        // At once, as a press that is answered late feels wrong.
        for (const { at, calls } of steps)
            if (at === 0) play(calls);
            else timers.push(setTimeout(() => play(calls), at * 1000));
    };
    return {
        /** Instead of what still plays. */
        start,
        /** Over and over, planned anew each time. */
        repeat(plan: () => readonly Step<Calls>[], seconds: number): void {
            const round = () => {
                start(plan());
                timers.push(setTimeout(round, seconds * 1000));
            };
            round();
        },
        stop,
    };
}
