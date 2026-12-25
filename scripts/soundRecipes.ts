import type { Sound } from './soundFile.ts';
import { GAME_RATE, makeGameReady } from './soundFile.ts';

/** A piece of a raw file, as loud as every sound of the game before `loudness`. */
export interface SoundPart {
    /** The name of the raw file, without its ending. */
    raw: string;
    /** Which part of the file, in seconds. All of it if missing. */
    cut?: { from: number; seconds: number };
    /** When it begins, in seconds. */
    at?: number;
    /** In dB. */
    loudness?: number;
}

/** A hoof has two halves, which land one after the other. */
const SECOND_BEAT = { at: 0.08, loudness: -6 };

/**
 * Sounds that are put together from raw files. Any other is a raw file of the same name. Raw files that
 * are only used here have names without a dash.
 */
export const RECIPES: Readonly<Record<string, readonly SoundPart[]>> = {
    'hoofWood-thunk1': [{ raw: 'woodThunk1' }, { raw: 'woodThunk3', ...SECOND_BEAT }],
    'hoofWood-thunk3': [{ raw: 'woodThunk3' }, { raw: 'woodThunk5', ...SECOND_BEAT }],
    'hoofWood-thunk5': [{ raw: 'woodThunk5' }, { raw: 'woodThunk1', ...SECOND_BEAT }],
    // Without a click before the stab.
    'pointHit-knifeStab58412': [{ raw: 'knifeStab58412', cut: { from: 0.075, seconds: 0.19 } }],
    // Slow swings, from shortly before they are loudest, or else they would be heard after they land.
    'bluntSwing-dark1': [{ raw: 'weaponDark1', cut: { from: 0.1, seconds: 0.4 } }],
    'bluntSwing-dark2': [{ raw: 'weaponDark2', cut: { from: 0.06, seconds: 0.45 } }],
    'bluntSwing-dark3': [{ raw: 'weaponDark3', cut: { from: 0.09, seconds: 0.42 } }],
    // Nobody seems to have recorded hooves on metal: a hoof, and a plate that rings under it.
    'hoofMetal-plate1': [{ raw: 'horseHoof1' }, { raw: 'metalBoot1' }],
    'hoofMetal-plate5': [{ raw: 'horseHoof4' }, { raw: 'metalBoot5' }],
    'stepMetal-plate1': [{ raw: 'metalBoot1' }],
    'stepMetal-plate5': [{ raw: 'metalBoot5' }],
    // Its first shake, of several.
    'mementoShake-snowGlobe2': [{ raw: 'snowGlobe2', cut: { from: 0.05, seconds: 0.75 } }],
    // A frog who can hold a note.
    'frogNote-kalimbaRibbit': [
        { raw: 'kalimbaSoftC2', cut: { from: 0, seconds: 1.8 } },
        { raw: 'frogRibbit1', loudness: -7 },
    ],
    // The bright one is piercing on its own, so it is only the edge of a deep one.
    'portal-deepVanish': [{ raw: 'portal-slowDeep' }, { raw: 'vanishQuick6', loudness: -14 }],
    // The clearest steps of a horse that walks by.
    'hoofStone-cobble1': [
        { raw: 'horseCobble', cut: { from: 2.67, seconds: 0.25 } },
        { raw: 'horseCobble', cut: { from: 9.9, seconds: 0.25 }, ...SECOND_BEAT },
    ],
    'hoofStone-cobble2': [
        { raw: 'horseCobble', cut: { from: 7.57, seconds: 0.25 } },
        { raw: 'horseCobble', cut: { from: 8.7, seconds: 0.2 }, ...SECOND_BEAT },
    ],
    'hoofStone-cobble3': [
        { raw: 'horseCobble', cut: { from: 8.7, seconds: 0.2 } },
        { raw: 'horseCobble', cut: { from: 6.43, seconds: 0.25 }, ...SECOND_BEAT },
    ],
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

/** Lays the parts over each other. Each begins when it is first heard, whatever silence its file has. */
export function mixParts(parts: readonly SoundPart[], read: (raw: string) => Sound): Sound {
    const layers = parts.map(({ raw, cut, at = 0, loudness = 0 }) => {
        const whole = read(raw);
        const { channels } = makeGameReady(cut ? cutOut(whole, cut) : whole);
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
