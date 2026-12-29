import type { Sound } from './soundFile.ts';
import { GAME_RATE, makeGameReady } from './soundFile.ts';

/** A piece of a raw file. */
export interface SoundPart {
    /** The name of the raw file, without its ending. */
    raw: string;
    /** Which part of the file, in seconds. All of it if missing. */
    cut?: { from: number; seconds: number };
    /** When it begins, in seconds. */
    at?: number;
    /** In dB, compared with how loud every other sound of the game is before `CueDef.loudness`. */
    loudness?: number;
    /** How much louder its highs are, in dB. Less than 0 is duller. */
    highs?: number;
    /** Whatever is higher than this many Hz is cut away, for what is harsh. */
    below?: number;
    /** How much higher it is played, in semitones, and so also faster. */
    note?: number;
    /** How long it takes to fade out at its end, in seconds. */
    fade?: number;
}

/** One of the frogs, sooner or later. */
const croak = (at: number, note: number, loudness = 0): SoundPart[] => [
    { raw: 'kalimbaSoftC2', cut: { from: 0, seconds: 1.6 }, fade: 0.8, at, note, loudness },
    { raw: 'frogRibbit1', at, note, loudness: loudness - 4 },
];

/** The loudest part of a gust. */
const GUST = { raw: 'windGust', cut: { from: 0.52, seconds: 0.45 }, fade: 0.25 } as const;

/** Crisp leaves over a warm swing that is so loud, as all of the leaves is high, which tires. */
const swingLeaves = (
    leaves: string,
    { body, loudness, note }: { body: string; loudness: number; note: number },
): SoundPart[] => [
    { raw: leaves, cut: { from: 0, seconds: 0.5 }, fade: 0.2, note, highs: -5 },
    { raw: body, cut: { from: 0, seconds: 0.5 }, fade: 0.2, note, loudness },
];

/**
 * Sounds that are put together from raw files. Any other is a raw file of the same name. Raw files that
 * are only used here have names without a dash.
 */
export const RECIPES: Readonly<Record<string, readonly SoundPart[]>> = {
    // Every hoof is heard as it comes down, so each file has a single beat, of the two that most raw ones have.
    'hoofWood-thunk2': [{ raw: 'woodThunk2', cut: { from: 0.035, seconds: 0.2 } }],
    'hoofWood-thunk3': [{ raw: 'woodThunk3', cut: { from: 0, seconds: 0.165 } }],
    'hoofWood-thunk4': [{ raw: 'woodThunk4', cut: { from: 0, seconds: 0.12 } }],
    'hoofWood-thunk5': [{ raw: 'woodThunk5', cut: { from: 0, seconds: 0.075 } }],
    // Slow swings, from shortly before they are loudest, or else they would be heard after they land.
    'bluntSwing-dark2': [{ raw: 'weaponDark2', cut: { from: 0.06, seconds: 0.45 } }],
    'bluntSwing-dark3': [{ raw: 'weaponDark3', cut: { from: 0.09, seconds: 0.42 } }],
    // Nobody seems to have recorded hooves on metal: a hoof, and a plate that rings under it.
    'hoofMetal-plate1': [
        { raw: 'horseHoof1', cut: { from: 0, seconds: 0.06 } },
        { raw: 'metalBoot1', cut: { from: 0.075, seconds: 0.2 } },
    ],
    'hoofMetal-plate5': [
        { raw: 'horseHoof4', cut: { from: 0, seconds: 0.085 } },
        { raw: 'metalBoot5', cut: { from: 0.075, seconds: 0.2 } },
    ],
    'hoofMetal-boots7': [{ raw: 'hoofMetal-boots7', cut: { from: 0.055, seconds: 0.2 } }],
    // Three steps on the same metal, one as bright as the other.
    'stepMetal-plate1': [{ raw: 'metalBoot1' }],
    'stepMetal-plate5': [{ raw: 'metalBoot5', highs: 6 }],
    'stepMetal-plate9': [{ raw: 'stepMetal-plate9', highs: -6 }],
    'stepStone-cobble16': [{ raw: 'stepStone-cobble16', highs: 3 }],
    // A can is cracked open, and gone in one gulp.
    'drink-canGulp': [
        { raw: 'sodaCanOpen', cut: { from: 0, seconds: 0.17 }, fade: 0.05 },
        { raw: 'humanSwallow', at: 0.18, loudness: -1 },
    ],
    // The first half of a long roll, without its sharpest highs.
    'dice-hardSurface': [
        { raw: 'diceHardSurface', cut: { from: 0, seconds: 0.72 }, fade: 0.2, highs: -5 },
    ],
    // Only the strike of long lightnings, as they are heard with every hit.
    'zap-lightningImpact10': [
        { raw: 'lightningImpact10', cut: { from: 0, seconds: 0.65 }, fade: 0.35, loudness: -4 },
    ],
    // What a staff fires, as long as a shot.
    'zapHeavy-lightningCast1': [
        { raw: 'lightningCast1', cut: { from: 0, seconds: 0.7 }, fade: 0.35, loudness: 4 },
    ],
    'staticStrike-lightningCast7': [
        { raw: 'lightningCast7', cut: { from: 0, seconds: 0.7 }, fade: 0.35 },
    ],
    'staticCast-lightningCast9': [
        { raw: 'lightningCast9', cut: { from: 0, seconds: 0.65 }, fade: 0.35, loudness: -2.5 },
    ],
    'staticShot-lightningProjectile1': [
        { raw: 'lightningProjectile1', cut: { from: 0, seconds: 0.7 }, fade: 0.35, loudness: -2.5 },
    ],
    'staticShotHeavy-lightningProjectile2': [
        { raw: 'lightningProjectile2', cut: { from: 0, seconds: 0.8 }, fade: 0.35 },
    ],
    // On trial: the user hears them by letter, and says which is best. One of each five is what there was before.
    'pointSwing-mixA': [{ raw: 'swingQuick1', cut: { from: 0.1, seconds: 0.35 }, fade: 0.15 }],
    'pointSwing-mixB': [{ raw: 'pointSwing-fencing59419' }],
    'pointSwing-mixC': [
        { raw: 'pointSwing-fencing59419', loudness: -3 },
        { raw: 'hollowRod5', cut: { from: 0.065, seconds: 0.25 }, fade: 0.1 },
    ],
    'pointSwing-mixD': [
        { raw: 'pointSwing-fencing59422', loudness: -4 },
        { raw: 'swingQuick1', cut: { from: 0.11, seconds: 0.3 }, fade: 0.15 },
    ],
    'pointSwing-mixE': [
        { raw: 'pointSwing-fencing59422', loudness: -7 },
        { raw: 'hollowRod5', cut: { from: 0.065, seconds: 0.3 }, fade: 0.1, note: 4 },
    ],
    // A deep breath of cold wind, with ice in it.
    'coldCast-mixA': [
        { ...GUST },
        { raw: 'freezeGlassy1', cut: { from: 0, seconds: 0.5 }, fade: 0.3, loudness: -10 },
    ],
    'coldCast-mixB': [
        { ...GUST },
        { raw: 'iceJingle3', cut: { from: 0, seconds: 0.4 }, fade: 0.25, loudness: -12, highs: -4 },
    ],
    'coldCast-mixC': [{ ...GUST }],
    'coldCast-mixD': [
        { ...GUST },
        { raw: 'iceWisp1', cut: { from: 0.12, seconds: 0.5 }, fade: 0.3, loudness: -11, highs: -4 },
    ],
    'coldCast-mixE': [
        { ...GUST },
        { raw: 'iceSpin6', cut: { from: 0, seconds: 0.45 }, fade: 0.25, loudness: -13, highs: -4 },
    ],
    // Heavy ones are lower, and more of them is the swing.
    'natureCast-leaves2': swingLeaves('cropGrab8', { body: 'acidImpact2', loudness: -4, note: 0 }),
    'natureCast-leaves3': swingLeaves('cropGrab10', { body: 'acidImpact5', loudness: 2, note: 0 }),
    'natureCastHeavy-leaves1': swingLeaves('cropGrab5', {
        ...{ body: 'acidImpact1', loudness: 2, note: -4 },
    }),
    'natureCastHeavy-leaves3': swingLeaves('cropGrab10', {
        ...{ body: 'acidImpact5', loudness: 8, note: -4 },
    }),
    'fireCastHeavy-designed3': [{ raw: 'fireCast-designed3', note: -3 }],
    'blast-designed3': [{ raw: 'fireCast-designed3', note: -6 }],
    // The cast again, short and deep.
    'fireHit-designed4': [
        { raw: 'fireCast-designed4', cut: { from: 0, seconds: 0.4 }, fade: 0.2, note: -4 },
    ],
    'spiritCast-shadow': [{ raw: 'shadowCast', cut: { from: 0.1, seconds: 0.5 }, fade: 0.2 }],
    // Its first boom, without the tail.
    'forceHit-sub58': [{ raw: 'forceHit-sub58', cut: { from: 0, seconds: 0.6 }, fade: 0.3 }],
    // Bark that closes, and stone that grows around it.
    'bark-fence': [
        { raw: 'barkEarth5' },
        { raw: 'barkStone9', cut: { from: 0.95, seconds: 1.1 }, fade: 0.5, at: 0.15, loudness: -4 },
    ],
    // A storm strikes the ground.
    'thunder-lightningArea3': [
        { raw: 'lightningArea3', cut: { from: 0, seconds: 1.5 }, fade: 0.9, loudness: -2.5 },
    ],
    'thunder-lightningArea4': [
        { raw: 'lightningArea4', cut: { from: 0, seconds: 1.5 }, fade: 0.9, loudness: 2.5 },
    ],
    'magic-sparkleCoin1': [{ raw: 'sparkleCoin1', cut: { from: 0, seconds: 1.3 }, fade: 0.5 }],
    // Its glitter goes on for longer than a drop should.
    'rare-bellGlitter': [{ raw: 'rare-bellGlitter', cut: { from: 0, seconds: 2 }, fade: 0.9 }],
    // Marbles in a glass, only at first.
    'mementoShake-marbles5': [{ raw: 'marblesGlass5', cut: { from: 0, seconds: 1.05 }, fade: 0.3 }],
    // As loud to the ear as the others of their cue.
    'critical-boneSnap2': [{ raw: 'critical-boneSnap2', loudness: -3.5 }],
    'critical-crackBlood1': [{ raw: 'critical-crackBlood1', loudness: 1.5 }],
    'critical-hammerCrunch3': [{ raw: 'critical-hammerCrunch3', loudness: 2 }],
    // Both stop at their loudest, so they are let go of just before.
    'warning-reverseLow': [
        { raw: 'warning-reverseLow', cut: { from: 0, seconds: 1.5 }, fade: 0.18 },
    ],
    'warning-whoosh43093': [
        { raw: 'warning-whoosh43093', cut: { from: 0, seconds: 0.8 }, fade: 0.18 },
    ],
    // A long quiet tail comes after it.
    'warning-lowReverse': [
        { raw: 'warning-lowReverse', cut: { from: 0.1, seconds: 0.85 }, fade: 0.12 },
    ],
    // Only the coins, before the register rings.
    'sell-registerCoins1': [
        { raw: 'sell-registerCoins1', cut: { from: 0, seconds: 0.47 }, fade: 0.1 },
    ],
    // The choir is proud of whoever has grown.
    'levelUp-frogChoir': [
        ...croak(0, 0),
        ...croak(0.15, 4),
        ...croak(0.3, 7),
        ...[0, 7, 12, 16].flatMap((note) => croak(0.5, note, -3)),
    ],
    // A frog who can hold a note.
    'frogNote-kalimbaRibbit': [
        { raw: 'kalimbaSoftC2', cut: { from: 0, seconds: 1.8 } },
        { raw: 'frogRibbit1', loudness: -7 },
    ],
    // The bright one is piercing on its own, so it is only the edge of a deep one.
    'portal-deepVanish': [{ raw: 'portal-slowDeep' }, { raw: 'vanishQuick6', loudness: -14 }],
    // Without what is harsh in it.
    'riftClose-puzzle': [{ raw: 'puzzlePortalClose', below: 3500 }],
    // The clearest steps of a horse that walks by.
    'hoofStone-cobble1': [{ raw: 'horseCobble', cut: { from: 2.67, seconds: 0.25 } }],
    'hoofStone-cobble2': [{ raw: 'horseCobble', cut: { from: 7.57, seconds: 0.25 } }],
    'hoofStone-cobble3': [{ raw: 'horseCobble', cut: { from: 8.7, seconds: 0.2 } }],
};

const cutOut = (
    { rate, channels }: Sound,
    { from, seconds }: { from: number; seconds: number },
) => ({
    rate,
    channels: channels.map((samples) =>
        samples.slice(Math.round(from * rate), Math.round((from + seconds) * rate)),
    ),
});

/** From here up is what `SoundPart.highs` changes, in Hz. */
const HIGHS = 700;

/**
 * The usual filter for that, a high shelf. Rather than making highs louder, it makes the rest quieter, so that
 * nothing goes beyond what a file can hold. Every part is levelled afterwards.
 */
export function changeHighs({ rate, channels }: Sound, decibels: number): Sound {
    const a = 10 ** (decibels / 40);
    const turn = (2 * Math.PI * HIGHS) / rate;
    const cos = Math.cos(turn);
    const slope = Math.SQRT2 * Math.sin(turn) * Math.sqrt(a);
    const [up, down] = [a + 1, a - 1];
    const gain = Math.min(1, 1 / a ** 2);
    const [b0, b1, b2, a0, a1, a2] = [
        a * (up + down * cos + slope),
        -2 * a * (down + up * cos),
        a * (up + down * cos - slope),
        up - down * cos + slope,
        2 * (down - up * cos),
        up - down * cos - slope,
    ];
    return applyFilter(
        { rate, channels },
        { b0: b0 * gain, b1: b1 * gain, b2: b2 * gain, a0, a1, a2 },
    );
}

/** The usual filter that lets only what is lower than `hertz` through, a low pass: 12 dB less for each octave above. */
export function cutAbove(sound: Sound, hertz: number): Sound {
    const turn = (2 * Math.PI * hertz) / sound.rate;
    const [cos, slope] = [Math.cos(turn), Math.sin(turn) * Math.SQRT1_2];
    const b1 = 1 - cos;
    return applyFilter(sound, {
        ...{ b0: b1 / 2, b1, b2: b1 / 2 },
        ...{ a0: 1 + slope, a1: -2 * cos, a2: 1 - slope },
    });
}

type Filter = Readonly<Record<'b0' | 'b1' | 'b2' | 'a0' | 'a1' | 'a2', number>>;

const applyFilter = ({ rate, channels }: Sound, { b0, b1, b2, a0, a1, a2 }: Filter): Sound => ({
    rate,
    channels: channels.map((samples) => {
        let [x1, x2, y1, y2] = [0, 0, 0, 0];
        return samples.map((x) => {
            const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
            [x2, x1, y2, y1] = [x1, x, y1, y];
            return y;
        });
    }),
});

/** As if it had been recorded at another rate. Whole hundreds, or else resampling it would take forever. */
const changeNote = ({ rate, channels }: Sound, note: number): Sound => ({
    rate: Math.round((rate * 2 ** (note / 12)) / 100) * 100,
    channels,
});

const fadeOut = (samples: Float32Array, seconds: number) => {
    const count = seconds * GAME_RATE;
    return samples.map((value, index) => value * Math.min(1, (samples.length - index) / count));
};

/** How loud a sound is compared with others, in dB: as loud as its loudest part. */
export const getLoudness = (parts: readonly SoundPart[]): number =>
    Math.max(...parts.map(({ loudness = 0 }) => loudness));

/** Lays the parts over each other. Each begins when it is first heard, whatever silence its file has. */
export function mixParts(parts: readonly SoundPart[], read: (raw: string) => Sound): Sound {
    const layers = parts.map(({ raw, cut, at = 0, loudness = 0, highs, below, note, fade }) => {
        const whole = read(raw);
        const piece = cut ? cutOut(whole, cut) : whole;
        const dulled = below === undefined ? piece : cutAbove(piece, below);
        const toned = highs === undefined ? dulled : changeHighs(dulled, highs);
        const ready = makeGameReady(note === undefined ? toned : changeNote(toned, note));
        const channels =
            fade === undefined
                ? ready.channels
                : ready.channels.map((samples) => fadeOut(samples, fade));
        return { channels, start: Math.round(at * GAME_RATE), gain: 10 ** (loudness / 20) };
    });
    const length = Math.max(
        ...layers.map(({ channels, start }) => start + (channels[0]?.length ?? 0)),
    );
    const mixed = [0, 1].map((side) => {
        const samples = new Float32Array(length);
        for (const { channels, start, gain } of layers)
            channels[side]?.forEach((value, index) => {
                samples[start + index] = (samples[start + index] ?? 0) + value * gain;
            });
        return samples;
    });
    return { rate: GAME_RATE, channels: mixed };
}
