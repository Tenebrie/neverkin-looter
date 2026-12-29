import type { VolumePart } from './mixGraph.ts';
import type { Mixer } from './mixer.ts';
import { createMixer, createSilentMixer } from './mixer.ts';

/** The sounds that were there when the client was built, see `rsbuild.config.ts`. */
declare const SOUND_FILES: readonly string[];

/** Loops of places are long, so each is loaded only where it is heard. */
const isLoop = (sound: string) => sound.startsWith('ambience-');

/** What players set the volume of, in percent, where it is kept, and what it is at first. */
const VOLUMES = {
    all: { storedAs: 'entailorment-volume', usual: 70 },
    effects: { storedAs: 'entailorment-volume-effects', usual: 100 },
    ambience: { storedAs: 'entailorment-volume-ambience', usual: 100 },
} as const satisfies Partial<Record<VolumePart, { storedAs: string; usual: number }>>;
export type OwnVolume = keyof typeof VOLUMES;

/** Players can't set it yet. */
const MUSIC_VOLUME = 1;

/** How long everything takes to fade out and back in, in seconds. */
const ASIDE_SECONDS = 0.5;

/** Twice as many percent are about twice as loud to us. */
const toLoudness = (percent: number): number => (percent / 100) ** 2;

function readVolume(part: OwnVolume): number {
    const { storedAs, usual } = VOLUMES[part];
    const stored = localStorage.getItem(storedAs);
    const volume = stored === null ? NaN : Number(stored);
    return volume >= 0 && volume <= 100 ? volume : usual;
}

/** From 0 to 100, kept in this browser for all of the game's pages. */
export interface VolumeControl {
    getVolume(part: OwnVolume): number;
    setVolume(part: OwnVolume, percent: number): void;
}

/**
 * How much of the game has no part in what the player hears now: all of it, or only the `place`, which is what goes
 * on by itself, while whatever the player asks to hear still sounds.
 */
export type Aside = 'nothing' | 'place' | 'all';

const ASIDE_PARTS: Readonly<Record<Aside, readonly VolumePart[]>> = {
    nothing: [],
    place: ['ambience', 'music'],
    all: ['all'],
};

export interface PageMixer extends VolumeControl {
    readonly mixer: Mixer;
    /** Every sound there is, by the names of their files. */
    readonly files: readonly string[];
    /** Whether there is a file for it. Where nobody listens, every sound counts as there. */
    isThere(sound: string): boolean;
    /** Fades that much of the game out, and the rest back in. May be called every frame. */
    setAside(aside: Aside): void;
}

/**
 * The mixer of a page, with every sound of the game, as loud as the player wants it. `extra` are files that only
 * this page has besides, which count as none of the game's.
 */
export function createPageMixer(extra: readonly string[] = []): PageMixer {
    const volumes: Record<OwnVolume, number> = {
        all: readVolume('all'),
        effects: readVolume('effects'),
        ambience: readVolume('ambience'),
    };
    let aside: Aside = 'nothing';
    // Nobody listens to a browser that a script controls, such as in tests and photo scenes.
    const isSilent = navigator.webdriver;
    const mixer = isSilent
        ? createSilentMixer()
        : createMixer([...SOUND_FILES.filter((sound) => !isLoop(sound)), ...extra], {
              all: toLoudness(volumes.all),
              effects: toLoudness(volumes.effects),
              ambience: toLoudness(volumes.ambience),
              music: MUSIC_VOLUME,
          });
    const getVolumeOf = (part: VolumePart) => {
        if (ASIDE_PARTS[aside].includes(part)) return 0;
        return part === 'music' ? MUSIC_VOLUME : toLoudness(volumes[part]);
    };
    const applyVolume = (part: VolumePart, seconds?: number) =>
        mixer.setVolume(part, getVolumeOf(part), seconds);

    // Before anything that keeps presses to itself.
    for (const type of ['pointerdown', 'keydown'] as const)
        window.addEventListener(type, () => mixer.unlock(), { capture: true });

    return {
        mixer,
        files: SOUND_FILES,
        isThere: (sound) => isSilent || SOUND_FILES.includes(sound),
        getVolume: (part) => volumes[part],
        setVolume(part, percent) {
            volumes[part] = percent;
            localStorage.setItem(VOLUMES[part].storedAs, `${percent}`);
            applyVolume(part);
        },
        setAside(wanted) {
            if (wanted === aside) return;
            const changed = new Set([...ASIDE_PARTS[aside], ...ASIDE_PARTS[wanted]]);
            aside = wanted;
            for (const part of changed) applyVolume(part, ASIDE_SECONDS);
        },
    };
}
