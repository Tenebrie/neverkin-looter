import type { Mixer } from './mixer.ts';
import { createMixer, createSilentMixer } from './mixer.ts';

/** The sounds that were there when the client was built, see `rsbuild.config.ts`. */
declare const SOUND_FILES: readonly string[];

/** Loops of places are long, so each is loaded only where it is heard. */
const isLoop = (sound: string) => sound.startsWith('ambience-');

const VOLUME_STORED_AS = 'entailorment-volume';
const USUAL_VOLUME = 70;

/** How long everything takes to fade out and back in, in seconds. */
const ASIDE_SECONDS = 0.5;

/** Twice as many percent are about twice as loud to us. */
const toLoudness = (percent: number): number => (percent / 100) ** 2;

function readVolume(): number {
    const stored = localStorage.getItem(VOLUME_STORED_AS);
    const volume = stored === null ? NaN : Number(stored);
    return volume >= 0 && volume <= 100 ? volume : USUAL_VOLUME;
}

export interface PageMixer {
    readonly mixer: Mixer;
    /** Every sound there is, by the names of their files. */
    readonly files: readonly string[];
    /** Whether there is a file for it. Where nobody listens, every sound counts as there. */
    isThere(sound: string): boolean;
    /** From 0 to 100, kept in this browser for all of its pages. */
    volume: number;
    /** Fades out for as long as the game has no part in what the player hears. May be called every frame. */
    setAside(isAside: boolean): void;
}

/** The mixer of a page, with every sound of the game, as loud as the player wants it. */
export function createPageMixer(): PageMixer {
    let volume = readVolume();
    let isAside = false;
    // Nobody listens to a browser that a script controls, such as in tests and photo scenes.
    const isSilent = navigator.webdriver;
    const mixer = isSilent
        ? createSilentMixer()
        : createMixer(
              SOUND_FILES.filter((sound) => !isLoop(sound)),
              { all: toLoudness(volume), music: 1 },
          );
    const applyVolume = (seconds?: number) =>
        mixer.setVolume(isAside ? 0 : toLoudness(volume), seconds);

    // Before anything that keeps presses to itself.
    for (const type of ['pointerdown', 'keydown'] as const)
        window.addEventListener(type, () => mixer.unlock(), { capture: true });

    return {
        mixer,
        files: SOUND_FILES,
        isThere: (sound) => isSilent || SOUND_FILES.includes(sound),
        get volume() {
            return volume;
        },
        set volume(wanted) {
            volume = wanted;
            localStorage.setItem(VOLUME_STORED_AS, `${volume}`);
            applyVolume();
        },
        setAside(isIt) {
            if (isIt === isAside) return;
            isAside = isIt;
            applyVolume(ASIDE_SECONDS);
        },
    };
}
