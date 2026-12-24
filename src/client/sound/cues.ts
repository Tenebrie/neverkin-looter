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
     * Sounds that would do, which play in a shuffled order until they are voted out. The file of each is called
     * after the cue and it, such as `hit-swordCut1.wav`.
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

const defineCues = <Name extends string>(cues: Record<Name, CueDef<NoInfer<Name>>>) => cues;

const HOOF = { loudness: -12, pitch: 3, variation: 3, voices: 3 };
const STEP = { loudness: -14, pitch: 3, variation: 3, voices: 3 };

export const CUES = defineCues({
    swing: {
        candidates: ['hollowRod8', 'mediumQuick', 'poleSwish2'],
        ...{ loudness: -7, pitch: 4, variation: 2.5, voices: 4 },
    },
    hit: {
        candidates: ['quickStab3', 'swordCut1', 'swordKill2'],
        ...{ loudness: -4, pitch: 3, variation: 2, voices: 5, isSudden: true },
        layers: [{ cue: 'thump', loudness: -8 }],
    },
    /** A hoof or a fist, for many of them in a row. */
    punch: {
        candidates: ['bodyHard2395', 'boxingGlove', 'sparGlove499', 'sparGlove504'],
        ...{ loudness: -3, pitch: 3.5, variation: 2.5, voices: 6, isSudden: true },
    },
    /** Something heavy lands on someone, such as both hind hooves. */
    slam: {
        candidates: ['body1', 'body2', 'doorKick2323', 'hugeStomp'],
        ...{ loudness: 2, pitch: 2, variation: 1.5, voices: 3, isSudden: true },
        layers: [{ cue: 'thump', loudness: 1 }],
        ducks: { by: -5, seconds: 0.12 },
    },
    critical: {
        candidates: ['boneSnap2', 'crackBlood1', 'hammerCrunch3'],
        ...{ loudness: 2, pitch: 2, variation: 1.5, voices: 3, isSudden: true },
        layers: [{ cue: 'thump', loudness: 2 }],
        ducks: { by: -6, seconds: 0.12 },
    },
    /** The weight under others. Never heard alone. */
    thump: {
        candidates: ['bodyHard612', 'punchSub4'],
        ...{ loudness: 0, pitch: 1, variation: 1, voices: 4, isSudden: true },
    },
    /** For firearms. */
    shot: {
        candidates: ['pistol57236', 'revolverClose3'],
        ...{ loudness: 1, pitch: 0.7, variation: 1, voices: 3, isSudden: true },
    },
    /** Static damage. */
    zap: {
        candidates: ['electrical32041', 'electricalShort'],
        ...{ loudness: -6, pitch: 2, variation: 1.5, voices: 3, isSudden: true },
    },
    ratDeath: {
        candidates: ['squeak2790', 'squeak2791'],
        ...{ loudness: -2, pitch: 3, variation: 2, voices: 3 },
    },
    // Steps, by feet and by what is under them, see `getFootfallCue`.
    hoofWood: { candidates: ['thunk1', 'thunk3', 'thunk5'], ...HOOF },
    hoofMetal: { candidates: ['plate1', 'plate5'], ...HOOF },
    hoofStone: { candidates: ['cobble1', 'cobble2', 'cobble3'], ...HOOF },
    stepWood: { candidates: ['deck8', 'house6'], ...STEP },
    stepMetal: { candidates: ['plate1', 'plate5', 'plate9'], ...STEP },
    stepStone: { candidates: ['cobble5', 'cobble16'], ...STEP },
    dodge: {
        candidates: ['clothJump5', 'clothJump7'],
        ...{ loudness: -6, pitch: 1.5, variation: 1, voices: 2 },
    },
    loot: {
        candidates: ['coinSingle', 'metalQuarter'],
        ...{ loudness: -7, pitch: 1.5, variation: 1.5, voices: 3 },
    },
    rare: {
        candidates: ['crystalGrab2', 'crystalShatter3', 'crystalUse'],
        ...{ loudness: 0, pitch: 0, variation: 0, voices: 2 },
    },
    /** A bet at the gambler's table. */
    dice: {
        candidates: ['tableThrow4', 'hardRoll'],
        ...{ loudness: -3, pitch: 1, variation: 1, voices: 2 },
    },
    warning: {
        candidates: ['darkCast9', 'reverseLow'],
        ...{ loudness: 1, pitch: 0.5, variation: 0, voices: 2 },
        spacing: 0.3,
        ducks: { by: -8, seconds: 0.35 },
    },
    portal: {
        candidates: ['deepVanish', 'slowDeep'],
        ...{ loudness: -2, pitch: 0.5, variation: 0, voices: 2 },
    },
    levelUp: {
        candidates: ['cardGrand3', 'tonalStinger4'],
        ...{ loudness: 0, pitch: 0, variation: 0, voices: 1 },
    },
});

export type CueName = keyof typeof CUES;
export type Cues = Readonly<Record<CueName, CueDef<CueName>>>;

export const CUE_NAMES = Object.keys(CUES) as CueName[];

/** The name of a candidate's file, without its ending. Votes go by it. */
export const getSoundName = (cue: string, candidate: string): string => `${cue}-${candidate}`;
