import type { AttackKind } from '../sim/content.ts';
import type { Tunable } from './tuning.ts';
import { tunable } from './tuning.ts';

// What a hit feels like, for the panel that the terminal's `hits` opens. All of it is only for the eye: nothing waits
// for a hit, and nobody else sees or hears of these values.

interface FeelPart {
    help: string;
    least: number;
    most: number;
    /** What it was before hits had any of this. For `WEIGHT_PARTS`, also what it is without the trial of heavier hits. */
    before: number;
    light: number;
    heavy: number;
}

/** The trial of heavier hits. `WEIGHT` switches all of it at once, so read these with `getWeight`. */
const WEIGHT_PARTS = {
    holds: {
        help: 'Seconds that whoever is hit is held on the blade, before the push lets go',
        ...{ least: 0, most: 0.25, before: 0, light: 0.045, heavy: 0.1 },
    },
    kills: {
        help: 'How many times as long a killing blow holds, and drags the blade',
        ...{ least: 1, most: 3, before: 1, light: 1.8, heavy: 1.5 },
    },
    crowd: {
        help: 'The part of the hold and of the drag that is left for everyone after the first whom a swing meets',
        ...{ least: 0, most: 1, before: 0, light: 0.35, heavy: 0.35 },
    },
    trembles: {
        help: 'How far a body trembles as it is held, in metres',
        ...{ least: 0, most: 0.2, before: 0, light: 0.03, heavy: 0.06 },
    },
    folds: {
        help: 'How far chest, head and arms give way from the blow, before the whole body tips',
        ...{ least: 0, most: 2, before: 0, light: 0.5, heavy: 1 },
    },
    together: {
        help: 'The part of the drag that waits until the hit is seen. The rest begins as the attack takes effect',
        ...{ least: 0, most: 1, before: 0, light: 1, heavy: 1 },
    },
    eases: {
        help: 'How smoothly the blade speeds up again after it dragged',
        ...{ least: 0, most: 1, before: 0, light: 1, heavy: 1 },
    },
} as const satisfies Record<string, FeelPart>;
export type WeightName = keyof typeof WEIGHT_PARTS;

export const FEEL_PARTS = {
    giveWay: {
        help: 'How far a body goes further than it is pushed, before it comes back, in metres',
        ...{ least: 0, most: 1.2, before: 0, light: 0.06, heavy: 0.14 },
    },
    returns: {
        help: 'Seconds until it is back',
        ...{ least: 0.08, most: 1, before: 0.22, light: 0.22, heavy: 0.38 },
    },
    flinch: {
        help: 'How far it is thrown out of its pose',
        ...{ least: 0, most: 2, before: 0, light: 0.35, heavy: 0.9 },
    },
    recovers: {
        help: 'Seconds until it has its pose again',
        ...{ least: 0.08, most: 1, before: 0.22, light: 0.22, heavy: 0.4 },
    },
    shake: {
        help: 'How much the camera shakes, as an attack is made and as it hits',
        ...{ least: 0, most: 0.4, before: 0.035, light: 0.05, heavy: 0 },
    },
    flash: {
        help: 'How bright a body lights up',
        ...{ least: 0, most: 2, before: 1, light: 1, heavy: 1.35 },
    },
    size: {
        help: 'How large the impact is',
        ...{ least: 0.3, most: 4, before: 1, light: 2.5, heavy: 1.35 },
    },
    drag: {
        help: 'Seconds that the blade drags as it meets a body',
        ...{ least: 0, most: 0.25, before: 0, light: 0.045, heavy: 0.1 },
    },
    follows: {
        help: 'How long a hit waits for the blade to get there, compared with how long that takes',
        ...{ least: 0, most: 3, before: 0, light: 1, heavy: 1 },
    },
    thrown: {
        help: 'How far a body is thrown that dies of it, in metres',
        ...{ least: 0, most: 5, before: 0.55, light: 1.3, heavy: 2.4 },
    },
    fades: {
        help: 'Seconds until a body is gone that died of it',
        ...{ least: 0.1, most: 1.2, before: 0.6, light: 0.35, heavy: 0.42 },
    },
    ...WEIGHT_PARTS,
} as const satisfies Record<string, FeelPart>;
export type FeelName = keyof typeof FEEL_PARTS;
export const FEEL_NAMES = Object.keys(FEEL_PARTS) as FeelName[];

/** What `tune` calls one of them. */
export const getFeelKey = (kind: AttackKind, name: FeelName) => `hits.${kind}.${name}`;

const defineFeel = (kind: AttackKind) =>
    Object.fromEntries(
        FEEL_NAMES.map((name) => {
            const { help, least, most, [kind]: initial } = FEEL_PARTS[name];
            return [name, tunable(getFeelKey(kind, name), initial, { least, most, help })];
        }),
    ) as Record<FeelName, Tunable>;

export const hitFeel: Readonly<Record<AttackKind, Record<FeelName, Tunable>>> = {
    light: defineFeel('light'),
    heavy: defineFeel('heavy'),
};

/** Whether hits have the weight that is on trial, 1, or are as before it, 0, whatever its sliders say. */
export const WEIGHT_KEY = 'hits.weight';
export const WEIGHT = tunable(WEIGHT_KEY, 1, {
    ...{ least: 0, most: 1 },
    help: 'At 1, hits hold and fold whom they meet. At 0, none of that is there',
});
/** What one part of the trial is right now. */
export const getWeight = (kind: AttackKind, name: WeightName): number =>
    WEIGHT.value > 0 ? hitFeel[kind][name].value : WEIGHT_PARTS[name].before;
