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
    /**
     * How far each is played higher or lower at most, in semitones. It also gets brighter or duller by that.
     * At least 2 for whatever comes often and has no tune, as it soon sounds repetitive otherwise.
     */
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
    candidates: ['swing-armA'],
    ...{ loudness: -7, pitch: 4, variation: 2.5, voices: 4 },
};
/** All that hits have in common, apart from their sounds. */
const HIT = {
    ...{ loudness: -4, pitch: 4, variation: 2, voices: 5, isSudden: true },
    layers: [{ cue: 'thump', loudness: -8 }],
} as const;
const SLAM: CueDef<'thump'> = {
    candidates: ['slam-body1'],
    ...{ loudness: 0, pitch: 3, variation: 1.5, voices: 3, isSudden: true },
    layers: [{ cue: 'thump', loudness: -3 }],
    ducks: { by: -3, seconds: 0.12 },
};
const ZAP = {
    ...{ loudness: -6, pitch: 3.5, variation: 2, voices: 3, isSudden: true },
} as const;

/** An element that leaves a weapon or a hand. Most have a single recording, so it varies a lot. */
const CAST = {
    ...{ loudness: -3, pitch: 3.5, variation: 2, voices: 3, isSudden: true, spacing: 0.04 },
} as const;
/** The same as it lands, along with the hit itself. */
const ELEMENT_HIT = {
    ...{ loudness: -1, pitch: 3.5, variation: 2, voices: 3, isSudden: true, spacing: 0.04 },
} as const;

/**
 * What strikes sound like, by when it is heard and what strikes, see `strikeCells.ts`. The first three are
 * for everything that has no sounds of its own, so new skills and weapons are never silent.
 */
const STRIKE_CUES = {
    swing: SWING,
    hit: {
        candidates: ['hit-blowA'],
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
        candidates: ['hit-swordKill2', 'bladeHit-swordKill3', 'bladeHit-swordKill4'],
        ...HIT,
    },
    pointSwing: {
        ...SWING,
        candidates: ['pointSwing-ownC'],
    },
    pointHit: {
        candidates: ['pointHit-ownB'],
        ...HIT,
    },
    bluntSwing: {
        ...SWING,
        candidates: ['bluntSwing-clubA'],
    },
    bluntHit: { candidates: ['bluntHit-paddedA'], ...HIT },
    /** Lighter than those of clubs, which it would borrow otherwise. */
    hoofSwing: SWING,
    /** Also for many of them in a row. */
    hoofHit: {
        candidates: ['punch-bodyHard2395'],
        ...{ loudness: -3, pitch: 3.5, variation: 2.5, voices: 6, isSudden: true },
    },
    /** Such as both hind hooves. */
    hoofSlam: SLAM,
    shotSwing: {
        candidates: [
            ...['shot-beefyClean1', 'shot-beefyClean2', 'shot-beefyClean3', 'shot-beefyClean4'],
            ...['shot-beefyRounded1', 'shot-beefyRounded2', 'shot-beefyRounded3'],
        ],
        ...{ loudness: -1, pitch: 2.5, variation: 1.5, voices: 3, isSudden: true },
    },
    shotHit: {
        candidates: ['shotHit-body54388', 'shotHit-body54389', 'shotHit-human2181'],
        ...HIT,
    },
    /** Only for what has no element with a sound of its own, see `elementSounds.ts`. */
    magicSwing: { ...CAST, candidates: ['forceCast-poof'] },
    magicHit: {
        candidates: ['shotHit-body54388', 'shotHit-body54389', 'shotHit-human2181'],
        ...HIT,
    },
} as const satisfies Readonly<
    Record<StrikeMoment, CueDef<'thump'>> & Partial<Record<CellName, CueDef<'thump'>>>
>;

const defineCues = <Name extends string>(cues: Record<Name, CueDef<NoInfer<Name>>>) => cues;

const OTHER_CUES = defineCues({
    /** Thrusts of heavy attacks, see `strikeWeights.ts`. */
    pointSwingHeavy: { ...SWING, loudness: -5, candidates: ['pointSwing-ownD'] },
    pointHitHeavy: { ...HIT, loudness: -2, candidates: ['pointHit-ownC'] },
    critical: {
        candidates: ['critical-breakA'],
        ...{ loudness: 2, pitch: 3, variation: 1.5, voices: 3, isSudden: true },
        layers: [{ cue: 'thump', loudness: -2 }],
        ducks: { by: -3, seconds: 0.12 },
    },
    /** The weight under others. Never heard alone. */
    thump: {
        candidates: ['thump-cleanA'],
        ...{ loudness: 2, pitch: 1, variation: 1, voices: 4, isSudden: true },
    },
    /** Static damage. */
    zap: { ...ZAP, candidates: ['zap-lightningImpact10'] },
    zapHeavy: { ...ZAP, candidates: ['zapHeavy-lightningCast1'] },
    staticCast: { ...ZAP, spacing: 0.04, candidates: ['staticCast-lightningCast9'] },
    staticShot: { ...ZAP, spacing: 0.04, candidates: ['staticShot-lightningProjectile1'] },
    staticShotHeavy: {
        ...{ ...ZAP, spacing: 0.04 },
        candidates: ['staticShotHeavy-lightningProjectile2'],
    },
    /** What built up on someone strikes. */
    staticStrike: { ...ZAP, loudness: -4, candidates: ['staticStrike-lightningCast7'] },
    fireCast: { ...CAST, candidates: ['fireCast-designed4'] },
    fireCastHeavy: { ...CAST, loudness: -1, candidates: ['fireCastHeavy-designed3'] },
    fireHit: { ...ELEMENT_HIT, candidates: ['fireHit-flameA'] },
    fireHitHeavy: { ...ELEMENT_HIT, candidates: ['fireHitHeavy-flameA'] },
    /** Someone catches fire. */
    ignite: { ...ELEMENT_HIT, candidates: ['fireHit-flameBurst7'] },
    coldCast: { ...CAST, candidates: ['coldCast-frostA'] },
    coldCastHeavy: { ...CAST, loudness: -1, candidates: ['coldCastHeavy-frostA'] },
    coldHit: { ...ELEMENT_HIT, candidates: ['coldHit-splinterA'] },
    coldHitHeavy: { ...ELEMENT_HIT, loudness: 1, candidates: ['coldHitHeavy-splinterA'] },
    // One recording for each moment, as the ear learns its pattern and trips over another. Only the pitch varies.
    natureCast: { ...CAST, candidates: ['natureCast-grownA'] },
    natureCastHeavy: {
        ...{ ...CAST, loudness: -1 },
        candidates: ['natureCastHeavy-grownA'],
    },
    natureHit: { ...ELEMENT_HIT, candidates: ['natureHit-grownD'] },
    natureHitHeavy: {
        ...{ ...ELEMENT_HIT, loudness: 1 },
        candidates: ['natureHitHeavy-grownA'],
    },
    forceCast: { ...CAST, candidates: ['forceCast-waveA'] },
    forceCastHeavy: { ...CAST, loudness: -1, candidates: ['forceCastHeavy-waveA'] },
    forceHit: { ...ELEMENT_HIT, candidates: ['forceHit-waveA'] },
    forceHitHeavy: { ...ELEMENT_HIT, loudness: 1, candidates: ['forceHitHeavy-waveA'] },
    kineticCast: { ...CAST, candidates: ['kineticCast-cannonballA'] },
    kineticCastHeavy: { ...CAST, loudness: -1, candidates: ['kineticCastHeavy-cannonballA'] },
    kineticHit: { ...ELEMENT_HIT, candidates: ['kineticHit-cannonballA'] },
    kineticHitHeavy: {
        ...ELEMENT_HIT,
        loudness: 1,
        candidates: ['kineticHitHeavy-cannonballA'],
    },
    spiritCast: { ...CAST, candidates: ['spiritCast-ghostA'] },
    spiritCastHeavy: { ...CAST, loudness: -1, candidates: ['spiritCastHeavy-ghostA'] },
    spiritHit: { ...ELEMENT_HIT, candidates: ['spiritHit-ghostA'] },
    spiritHitHeavy: { ...ELEMENT_HIT, loudness: 1, candidates: ['spiritHitHeavy-ghostA'] },
    astralCast: { ...CAST, candidates: ['astralCast-moonA'] },
    astralCastHeavy: { ...CAST, loudness: -1, candidates: ['astralCastHeavy-moonA'] },
    astralHit: { ...ELEMENT_HIT, candidates: ['astralHit-moonA'] },
    astralHitHeavy: { ...ELEMENT_HIT, loudness: 1, candidates: ['astralHitHeavy-moonA'] },
    lifeCast: { ...CAST, candidates: ['lifeCast-doveA'] },
    lifeCastHeavy: { ...CAST, loudness: -1, candidates: ['lifeCastHeavy-doveA'] },
    lifeHit: { ...ELEMENT_HIT, candidates: ['lifeHit-doveA'] },
    lifeHitHeavy: { ...ELEMENT_HIT, loudness: 1, candidates: ['lifeHitHeavy-doveA'] },
    /** Something grows to protect someone. */
    bark: {
        candidates: ['bark-fence'],
        ...{ loudness: -3, pitch: 2, variation: 1.5, voices: 2 },
    },
    // Stand-ins from what we have, for skills without sounds of their own, see `CAST_SOUNDS`.
    cardThrow: {
        candidates: ['pointSwing-fencing59419', 'pointSwing-fencing59422'],
        ...{ loudness: -8, pitch: 4, variation: 2, voices: 4 },
        spacing: 0.05,
    },
    /** Magic that isn't thrown at anyone. */
    conjure: {
        candidates: ['lifeCast-flutter'],
        ...{ loudness: -9, pitch: 3, variation: 1.5, voices: 2 },
    },
    /** The ground breaks open. */
    earthBurst: {
        candidates: ['earthBurst-impact7'],
        ...{ loudness: -2, pitch: 3, variation: 2, voices: 3, isSudden: true },
        layers: [{ cue: 'thump', loudness: -5 }],
        spacing: 0.05,
    },
    /** What goes off whose element has no sound for that. */
    poof: {
        candidates: ['forceCast-poof'],
        ...{ loudness: -4, pitch: 3, variation: 2, voices: 4, isSudden: true },
        layers: [{ cue: 'thump', loudness: -5 }],
        spacing: 0.05,
    },
    /** Fire goes off. */
    blast: {
        candidates: ['blast-designed3'],
        ...{ loudness: -4, pitch: 3, variation: 2, voices: 4, isSudden: true },
        layers: [{ cue: 'thump', loudness: -5 }],
        spacing: 0.05,
    },
    ratDeath: {
        candidates: ['ratDeath-squeak2790', 'ratDeath-squeak2791'],
        ...{ loudness: -2, pitch: 3, variation: 2, voices: 3 },
    },
    // Steps, by feet and by what is under them, see `getFootfallCue`.
    hoofWood: {
        candidates: ['hoofWood-thunk2', 'hoofWood-thunk3', 'hoofWood-thunk4', 'hoofWood-thunk5'],
        ...HOOF,
    },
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
    stepWood: {
        candidates: ['stepWood-house3', 'stepWood-house4', 'stepWood-house5', 'stepWood-house6'],
        ...STEP,
    },
    stepMetal: {
        candidates: ['stepMetal-plate1', 'stepMetal-plate5', 'stepMetal-plate9'],
        ...STEP,
    },
    stepStone: { candidates: ['stepStone-cobble5', 'stepStone-cobble16'], ...STEP },
    dodge: {
        candidates: ['dodge-clothJump5', 'dodge-clothJump7'],
        ...{ loudness: -6, pitch: 3, variation: 1.5, voices: 2 },
    },
    /** Evasion takes a hit, and wind goes past. A stand-in, higher than any swing, and unlike the cloth of a dodge. */
    evaded: {
        candidates: ['pointSwing-fencing59419', 'pointSwing-fencing59422'],
        ...{ loudness: 1, pitch: 2, variation: 1.5, voices: 3 },
    },
    /** An item flies out of whoever dropped it. */
    drop: {
        candidates: ['loot-leatherDrop1', 'loot-leatherDrop2'],
        ...{ loudness: -10, pitch: 3, variation: 2, voices: 3 },
    },
    /** An item lands. Better ones add a sound of their own. */
    loot: {
        candidates: ['loot-armorRare1'],
        ...{ loudness: -7, pitch: 3, variation: 2, voices: 3 },
    },
    /** An item is picked up, from the ground or in the inventory. */
    pickUp: {
        candidates: ['pickUp-clothGrab4'],
        ...{ loudness: -10, pitch: 3, variation: 2, voices: 2 },
    },
    /** For a little scrap on the ground, once enemies drop any. */
    scrap: {
        candidates: ['loot-coinSingle'],
        ...{ loudness: -7, pitch: 3, variation: 2, voices: 3 },
    },
    /** Something was bought: it changes hands, and the scrap for it after. */
    buy: {
        candidates: ['loot-leatherDrop1', 'loot-leatherDrop2'],
        ...{ loudness: -6, pitch: 2, variation: 1, voices: 2 },
        layers: [{ cue: 'scrap', loudness: -5 }],
    },
    /** Something was sold. The scrap is what one hears. */
    sell: {
        candidates: ['sell-coinPurse1', 'sell-registerCoins1'],
        ...{ loudness: -4, pitch: 3, variation: 1, voices: 2 },
        layers: [{ cue: 'drop', loudness: -4 }],
    },
    /** What every item better than common has in its sound, so that they are one family. */
    sparkle: {
        candidates: ['magic-sparkleCoin1'],
        ...{ loudness: -5, pitch: 2, variation: 1, voices: 2 },
    },
    /** A magic item lands. */
    magic: {
        candidates: ['magic-sparkleCoin1'],
        ...{ loudness: -5, pitch: 2, variation: 1, voices: 2 },
        layers: [{ cue: 'loot', loudness: -2 }],
    },
    rare: {
        candidates: ['rare-bellGlitter'],
        ...{ loudness: -2, pitch: 0, variation: 0, voices: 2 },
        layers: [
            { cue: 'sparkle', loudness: 0 },
            { cue: 'loot', loudness: -5 },
        ],
    },
    /** Hardly ever heard, so it may stop a fight for a moment. */
    legendary: {
        candidates: ['legendary-crystalBell'],
        ...{ loudness: 4, pitch: 0, variation: 0, voices: 1, ducks: { by: -8, seconds: 0.9 } },
        layers: [
            { cue: 'sparkle', loudness: 3 },
            { cue: 'loot', loudness: -4 },
        ],
    },
    /** A chest opens, before what was in it lands. */
    chest: {
        candidates: ['chest-glistenOpen'],
        ...{ loudness: -1, pitch: 2, variation: 1, voices: 1 },
    },
    // Stand-ins from what we have, for the monsters of Wetfield.
    /** Bags and all that was in them come down everywhere. */
    strewn: {
        candidates: ['loot-leatherDrop1', 'loot-leatherDrop2'],
        ...{ loudness: 2, pitch: 4, variation: 2, voices: 3 },
        layers: [{ cue: 'scrap', loudness: -2 }],
    },
    /** Something that heals drops, for whoever gets there first. Soft, as it comes often. */
    treat: {
        candidates: ['treat-gemDroplet'],
        ...{ loudness: -8, pitch: 2, variation: 1.5, voices: 2 },
    },
    /** A display figure hits the floor and comes apart. */
    shattered: {
        candidates: ['shattered-plasticBox'],
        ...{ loudness: 0, pitch: 4, variation: 2, voices: 5 },
    },
    /** Something of metal falls over. */
    crash: {
        candidates: ['hoofMetal-plate1', 'hoofMetal-plate5'],
        ...{ loudness: 3, pitch: 4, variation: 2, voices: 3 },
        layers: [{ cue: 'thump', loudness: -4 }],
    },
    /** The weight of a wide barrel, under the bang of the shot. */
    barrel: {
        candidates: ['thump-cleanA'],
        ...{ loudness: 4, pitch: 2, variation: 1, voices: 2, isSudden: true },
    },
    /** Both at once. */
    barrels: {
        candidates: ['slam-body1', 'slam-bodyKick'],
        ...{ loudness: 3, pitch: 2, variation: 1, voices: 2, isSudden: true },
        layers: [{ cue: 'thump', loudness: 3 }],
        ducks: { by: -3, seconds: 0.15 },
    },
    /** Somebody opens a tin and drinks it. */
    tin: {
        candidates: ['drink-canGulp'],
        ...{ loudness: 0, pitch: 3, variation: 1.5, voices: 2 },
    },
    /** A memento lands, unlike any gear. */
    memento: {
        candidates: ['rare-crystalUse'],
        ...{ loudness: -2, pitch: 0, variation: 0, voices: 2 },
        layers: [{ cue: 'loot', loudness: -6 }],
    },
    /** A bet at the gambler's table. */
    dice: {
        candidates: ['dice-hardSurface'],
        ...{ loudness: -3, pitch: 2, variation: 1, voices: 2 },
    },
    /** A key turns an affix of an item. */
    keyWind: {
        candidates: ['keyWind-alarmClock1', 'keyWind-alarmClock2'],
        ...{ loudness: -3, pitch: 2, variation: 1, voices: 2 },
    },
    /** A memento gives an item something. */
    mementoGain: {
        candidates: ['mementoGain-solidStrike'],
        ...{ loudness: -4, pitch: 2, variation: 1, voices: 2 },
    },
    /** A snow globe is shaken. */
    mementoShake: {
        candidates: ['mementoShake-marbles5'],
        ...{ loudness: -2, pitch: 2, variation: 1, voices: 2 },
    },
    /** One of the choir, at the pitch of its note. */
    frogNote: {
        candidates: ['frogNote-kalimbaRibbit'],
        ...{ loudness: -3, pitch: 0, variation: 0.5, voices: 6 },
    },
    /** Swells until what it warns of happens, see `CueCall.lasts`, and then comes `struck`. */
    warning: {
        candidates: [
            'warning-deepWhoosh',
            'warning-lowReverse',
            'warning-reverseLow',
            'warning-whoosh43093',
        ],
        ...{ loudness: -7, pitch: 1.5, variation: 1, voices: 2 },
        spacing: 0.3,
    },
    /** The area that was warned of is hit, whether anyone is still there or not. */
    struck: {
        candidates: ['slam-body1', 'slam-bodyKick'],
        ...{ loudness: -3, pitch: 3, variation: 1.5, voices: 3, isSudden: true },
        layers: [{ cue: 'thump', loudness: -4 }],
    },
    /** The same for lightning. */
    thunder: {
        candidates: ['thunder-lightningArea3', 'thunder-lightningArea4'],
        ...{ loudness: -6, pitch: 3, variation: 1.5, voices: 3, isSudden: true },
        layers: [{ cue: 'thump', loudness: -4 }],
    },
    portal: {
        candidates: ['portal-deepVanish', 'portal-slowDeep'],
        ...{ loudness: -2, pitch: 0.5, variation: 0, voices: 2 },
    },
    /** A rift opens in its gate, and closes. */
    riftOpen: {
        candidates: ['riftOpen-airyHit'],
        ...{ loudness: 0, pitch: 2, variation: 0, voices: 1 },
    },
    riftClose: {
        candidates: ['riftClose-puzzle'],
        ...{ loudness: -2, pitch: 2, variation: 0, voices: 1 },
    },
    levelUp: {
        candidates: ['levelUp-frogChoir'],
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
