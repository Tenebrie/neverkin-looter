import { readFileSync } from 'node:fs';
import { isRecord } from '../src/net/messageChecks.ts';
import { readBoughtSounds } from './boughtSounds.ts';
import type { SpareSound } from '../src/soundLibrary/soundPile.ts';
import type { Standing } from './soundStandings.ts';
import { findStandingProblem, isSaid, listPile } from './soundStandings.ts';

// What `docs/madeSounds.json` says about every sound that is our own, so that we may pass it on.

/** All that it takes to have a model make the same sound again, see `makeSounds.ts`. */
export interface SoundOrder {
    /** What it was asked for. */
    prompt: string;
    seconds: number;
    seed: number;
    steps: number;
}
/** One of the sounds that were built from layers, see `designSounds.ts`. */
export interface SoundDesign {
    /** The file in `docs/soundDesigns`, without `.sfx.json`. */
    design: string;
    /** Which of the sounds in it. */
    id: string;
}
export type MadeSound = (SoundOrder | SoundDesign) & Standing;
export type MadeSounds = Readonly<Record<string, MadeSound>>;

function findProblem(sound: unknown): string | undefined {
    if (!isRecord(sound)) return 'is not a sound';
    if (sound.design !== undefined) {
        if (!isSaid(sound.design) || !isSaid(sound.id)) return 'does not say its design and id';
    } else {
        if (!isSaid(sound.prompt)) return 'does not say what it was asked for';
        for (const part of ['seconds', 'seed', 'steps'])
            if (typeof sound[part] !== 'number') return `does not say its ${part}`;
    }
    return findStandingProblem(sound);
}

export function toMadeSounds(value: unknown): MadeSounds {
    if (!isRecord(value)) throw new Error('The made sounds are not a list by name');
    for (const [name, sound] of Object.entries(value)) {
        const problem = findProblem(sound);
        if (problem !== undefined) throw new Error(`${name} ${problem}`);
    }
    return value as unknown as MadeSounds;
}

export const MADE_SOUNDS = new URL('../docs/madeSounds.json', import.meta.url);

export const readMadeSounds = (): MadeSounds =>
    toMadeSounds(JSON.parse(readFileSync(MADE_SOUNDS, 'utf8')));

/** Where every sound stands that we have, bought or made. No name may be in both. */
export function readAllSounds(): Readonly<Record<string, Standing>> {
    const [bought, made] = [readBoughtSounds(), readMadeSounds()];
    const twice = Object.keys(made).find((name) => Object.hasOwn(bought, name));
    if (twice !== undefined) throw new Error(`${twice} is bought and made`);
    return { ...bought, ...made };
}

/** All that isn't in the game and may still come into it: what we made first, and then what was bought. */
export const listSpareSounds = (): SpareSound[] => [
    ...listPile(readMadeSounds()).map((spare) => ({ ...spare, isOurs: true as const })),
    ...listPile(readBoughtSounds()),
];
