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

export interface PageMixer extends VolumeControl {
    readonly mixer: Mixer;
    /** Every sound there is, by the names of their files. */
    readonly files: readonly string[];
    /** Whether there is a file for it. Where nobody listens, every sound counts as there. */
    isThere(sound: string): boolean;
    /** Fades out for as long as the game has no part in what the player hears. May be called every frame. */
    setAside(isAside: boolean): void;
}

/** The mixer of a page, with every sound of the game, as loud as the player wants it. */
export function createPageMixer(): PageMixer {
    const volumes: Record<OwnVolume, number> = {
        all: readVolume('all'),
        effects: readVolume('effects'),
        ambience: readVolume('ambience'),
    };
    let isAside = false;
    // Nobody listens to a browser that a script controls, such as in tests and photo scenes.
    const isSilent = navigator.webdriver;
    const mixer = isSilent
        ? createSilentMixer()
        : createMixer(
              SOUND_FILES.filter((sound) => !isLoop(sound)),
              {
                  all: toLoudness(volumes.all),
                  effects: toLoudness(volumes.effects),
                  ambience: toLoudness(volumes.ambience),
                  music: 1,
              },
          );
    const applyVolume = (part: OwnVolume, seconds?: number) =>
        mixer.setVolume(part, part === 'all' && isAside ? 0 : toLoudness(volumes[part]), seconds);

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
        setAside(isIt) {
            if (isIt === isAside) return;
            isAside = isIt;
            applyVolume('all', ASIDE_SECONDS);
        },
    };
}
