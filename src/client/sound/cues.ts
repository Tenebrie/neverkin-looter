import type { StrikeMoment } from '../../sim/strikes.ts';
import type { CellName } from './strikeCells.ts';

// Every sound of the game, by what it is for. All loudness is in dB, and 0 is as loud as a file is
// after `npm run dev` has levelled it. How they are chosen and mixed is in `docs/soundPlan.md`.

/**
 * How much what happened matters to whoever listens, and so how loud it is: what can kill us, then
 * what we do ourselves, then what our friends do, then the rest.
 */
export const IMPORTANCE = { danger: 0, own: -4, friend: -10, rest: -14 } as const;
export type Importance = keyof typeof IMPORTANCE;

export interface CueDef<Name extends string = string> {
    /**
     * Sounds that would do, which play in a shuffled order until they are voted out, by the names of their files
     * without the ending. Each is named after the cue that it was found for, which it keeps in others,
     * as votes go by it.
     */
    candidates: readonly string[];
    /** Compared with other cues of the same importance. */
    loudness: number;
    /** How far each is played higher or lower at most, in semitones. It also gets brighter or duller by that. */
    pitch: number;
    /** How much louder or quieter each is at most. */
    variation: number;
    /** How many of it can be heard at once. */
    voices: number;
    /** More within this many seconds of one aren't heard. */
    spacing?: number;
    /** Other cues that sound along with it, and how much quieter. */
    layers?: readonly { cue: Name; loudness: number }[];
    /** Strikes at once: whatever leads up to it in the file is cut away. */
    isSudden?: boolean;
    /** Makes everything else quieter for a moment, if it is our own or a danger. */
    ducks?: { by: number; seconds: number };
}

// Sudden, as feet are heard when they are seen to come down. Hooves are quieter, as there are four of them.
const HOOF = { loudness: -14, pitch: 3, variation: 3, voices: 8, isSudden: true };
const STEP = { loudness: -14, pitch: 3, variation: 3, voices: 4, isSudden: true };

const SWING: CueDef<never> = {
    candidates: ['swing-hollowRod8', 'swing-mediumQuick', 'swing-poleSwish2'],
    ...{ loudness: -7, pitch: 4, variation: 2.5, voices: 4 },
};
/** All that hits have in common, apart from their sounds. */
const HIT = {
    ...{ loudness: -4, pitch: 3, variation: 2, voices: 5, isSudden: true },
    layers: [{ cue: 'thump', loudness: -8 }],
} as const;
const SLAM: CueDef<'thump'> = {
    candidates: ['slam-body1', 'slam-body2', 'slam-doorKick2323', 'slam-hugeStomp'],
    ...{ loudness: 2, pitch: 2, variation: 1.5, voices: 3, isSudden: true },
    layers: [{ cue: 'thump', loudness: 1 }],
    ducks: { by: -5, seconds: 0.12 },
};
const ZAP: CueDef<never> = {
    candidates: ['zap-electrical32041', 'zap-electricalShort'],
    ...{ loudness: -6, pitch: 2, variation: 1.5, voices: 3, isSudden: true },
};

/**
 * What strikes sound like, by when it is heard and what strikes, see `strikeCells.ts`. The first three are
 * for everything that has no sounds of its own, so new skills and weapons are never silent.
 */
const STRIKE_CUES = {
    swing: SWING,
    hit: {
        candidates: ['hit-quickStab3', 'hit-swordCut1', 'hit-swordKill2'],
        ...HIT,
    },
    /** Something heavy lands on someone. */
    slam: SLAM,
    bladeSwing: {
        ...SWING,
        candidates: [
            ...['bladeSwing-metal1', 'bladeSwing-metal3', 'bladeSwing-metal4'],
            ...['bladeSwing-metal5'],
        ],
    },
    bladeHit: {
        candidates: [
            ...['hit-swordCut1', 'hit-swordKill2', 'bladeHit-swordKill1'],
            ...['bladeHit-swordKill4', 'bladeHit-swordKill5'],
        ],
        ...HIT,
    },
    pointSwing: {
        ...SWING,
        candidates: [
            ...['pointSwing-fencing59418', 'pointSwing-fencing59419'],
            ...['pointSwing-fencing59422'],
        ],
    },
    pointHit: {
        candidates: [
            ...['hit-quickStab3', 'pointHit-knifeStab58412', 'pointHit-knifeImpact1'],
            ...['pointHit-spearArrow'],
        ],
        ...HIT,
    },
    bluntSwing: {
        ...SWING,
        candidates: ['bluntSwing-dark1', 'bluntSwing-dark2', 'bluntSwing-dark3'],
    },
    bluntHit: { candidates: ['bluntHit-club1', 'bluntHit-club2', 'bluntHit-club4'], ...HIT },
    /** Lighter than those of clubs, which it would borrow otherwise. */
    hoofSwing: SWING,
    /** Also for many of them in a row. */
    hoofHit: {
        candidates: [
            ...['punch-bodyHard2395', 'punch-boxingGlove'],
            ...['punch-sparGlove499', 'punch-sparGlove504'],
        ],
        ...{ loudness: -3, pitch: 3.5, variation: 2.5, voices: 6, isSudden: true },
    },
    /** Such as both hind hooves. */
    hoofSlam: SLAM,
    shotSwing: {
        candidates: ['shot-pistol57236', 'shot-revolverClose3'],
        ...{ loudness: 1, pitch: 0.7, variation: 1, voices: 3, isSudden: true },
    },
    shotHit: {
        candidates: ['shotHit-body54388', 'shotHit-body54389', 'shotHit-human2181'],
        ...HIT,
    },
    magicSwing: ZAP,
    magicHit: { candidates: ['magicHit-flame1', 'magicHit-flame3', 'magicHit-flame4'], ...HIT },
} as const satisfies Readonly<
    Record<StrikeMoment, CueDef<'thump'>> & Partial<Record<CellName, CueDef<'thump'>>>
>;

const defineCues = <Name extends string>(cues: Record<Name, CueDef<NoInfer<Name>>>) => cues;

const OTHER_CUES = defineCues({
    critical: {
        candidates: ['critical-boneSnap2', 'critical-crackBlood1', 'critical-hammerCrunch3'],
        ...{ loudness: 2, pitch: 2, variation: 1.5, voices: 3, isSudden: true },
        layers: [{ cue: 'thump', loudness: 2 }],
        ducks: { by: -6, seconds: 0.12 },
    },
    /** The weight under others. Never heard alone. */
    thump: {
        candidates: ['thump-bodyHard612', 'thump-punchSub4'],
        ...{ loudness: 0, pitch: 1, variation: 1, voices: 4, isSudden: true },
    },
    /** Static damage. */
    zap: ZAP,
    ratDeath: {
        candidates: ['ratDeath-squeak2790', 'ratDeath-squeak2791'],
        ...{ loudness: -2, pitch: 3, variation: 2, voices: 3 },
    },
    // Steps, by feet and by what is under them, see `getFootfallCue`.
    hoofWood: { candidates: ['hoofWood-thunk1', 'hoofWood-thunk3', 'hoofWood-thunk5'], ...HOOF },
    hoofMetal: {
        candidates: [
            'hoofMetal-plate1',
            'hoofMetal-plate5',
            'hoofMetal-boots4',
            'hoofMetal-boots7',
        ],
        ...HOOF,
    },
    hoofStone: {
        candidates: ['hoofStone-cobble1', 'hoofStone-cobble2', 'hoofStone-cobble3'],
        ...HOOF,
    },
    stepWood: { candidates: ['stepWood-deck8', 'stepWood-house6'], ...STEP },
    stepMetal: {
        candidates: ['stepMetal-plate1', 'stepMetal-plate5', 'stepMetal-plate9'],
        ...STEP,
    },
    stepStone: { candidates: ['stepStone-cobble5', 'stepStone-cobble16'], ...STEP },
    dodge: {
        candidates: ['dodge-clothJump5', 'dodge-clothJump7'],
        ...{ loudness: -6, pitch: 1.5, variation: 1, voices: 2 },
    },
    loot: {
        candidates: ['loot-coinSingle', 'loot-metalQuarter'],
        ...{ loudness: -7, pitch: 1.5, variation: 1.5, voices: 3 },
    },
    rare: {
        candidates: ['rare-crystalGrab2', 'rare-crystalShatter3', 'rare-crystalUse'],
        ...{ loudness: 0, pitch: 0, variation: 0, voices: 2 },
    },
    /** A bet at the gambler's table. */
    dice: {
        candidates: ['dice-tableThrow4', 'dice-hardRoll'],
        ...{ loudness: -3, pitch: 1, variation: 1, voices: 2 },
    },
    /** A key turns an affix of an item. */
    keyWind: {
        candidates: ['keyWind-alarmClock1', 'keyWind-alarmClock2'],
        ...{ loudness: -3, pitch: 1, variation: 1, voices: 2 },
    },
    /** A memento gives an item something. */
    mementoGain: {
        candidates: ['mementoGain-solidStrike'],
        ...{ loudness: -4, pitch: 1, variation: 1, voices: 2 },
    },
    /** A snow globe is shaken. */
    mementoShake: {
        candidates: ['mementoShake-snowGlobe2'],
        ...{ loudness: -2, pitch: 1, variation: 1, voices: 2 },
    },
    /** One of the choir, at the pitch of its note. */
    frogNote: {
        candidates: ['frogNote-kalimbaRibbit'],
        ...{ loudness: -3, pitch: 0, variation: 0.5, voices: 6 },
    },
    warning: {
        candidates: ['warning-darkCast9', 'warning-reverseLow'],
        ...{ loudness: 1, pitch: 0.5, variation: 0, voices: 2 },
        spacing: 0.3,
        ducks: { by: -8, seconds: 0.35 },
    },
    portal: {
        candidates: ['portal-deepVanish', 'portal-slowDeep'],
        ...{ loudness: -2, pitch: 0.5, variation: 0, voices: 2 },
    },
    levelUp: {
        candidates: ['levelUp-cardGrand3', 'levelUp-tonalStinger4'],
        ...{ loudness: 0, pitch: 0, variation: 0, voices: 1 },
    },
});

const ALL_CUES = { ...STRIKE_CUES, ...OTHER_CUES };

export type CueName = keyof typeof ALL_CUES;
export type Cues = Readonly<Record<CueName, CueDef<CueName>>>;
export const CUES: Cues = ALL_CUES;

export const CUE_NAMES = Object.keys(CUES) as CueName[];

/** Whether a sound has to strike at once, as any of the cues that use it asks for. */
export const isSudden = (sound: string, cues: Readonly<Record<string, CueDef>> = CUES): boolean =>
    Object.values(cues).some((def) => def.isSudden && def.candidates.includes(sound));
