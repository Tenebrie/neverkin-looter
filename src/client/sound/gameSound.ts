import type { SoundOpinion, SoundVerdict } from '../../net/protocol.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import type { Vec2 } from '../../sim/world.ts';
import type { CueName } from './cues.ts';
import { CUES, getSoundName } from './cues.ts';
import type { HeardSound } from './lastHeard.ts';
import { createLastHeard } from './lastHeard.ts';
import { createMixer, createSilentMixer } from './mixer.ts';
import type { HeardFrame } from './soundTriggers.ts';
import { createSoundTriggers } from './soundTriggers.ts';
import { createSoundVotes } from './soundVotes.ts';
import type { CueCall } from './voices.ts';
import { createVoices, fadeByDistance } from './voices.ts';

/** The sounds that were there when the client was built, see `rsbuild.config.ts`. */
declare const SOUND_FILES: readonly string[];

const VOLUME_STORED_AS = 'entailorment-volume';
const USUAL_VOLUME = 70;

/** Twice as many percent are about twice as loud to us. */
const toLoudness = (percent: number): number => (percent / 100) ** 2;

/** Where a candidate stands: whether its file is there, and what the player thinks of it. */
export interface CandidateStatus extends SoundOpinion {
    sound: string;
    isThere: boolean;
}

/** All that is heard of the game. */
export interface GameSound {
    /** Call once for every frame that is shown, with where the camera looks. */
    hear(frame: HeardFrame, focus: Vec2): void;
    /** For another world, whose ids mean something else. */
    startOver(): void;
    /** Plays a cue as if we had set it off. Resolves with the names of what is heard. */
    play(cue: CueName): Promise<string[]>;
    /** Plays one sound of a cue on its own, to be sure which one it is. */
    playAlone(cue: CueName, sound: string): void;
    /** From 0 to 100, kept in this browser. */
    volume: number;
    /** Silent while something else has the player's ears, such as the card table. */
    setAside(isAside: boolean): void;
    /** What was heard in the last `HEARD_WITHIN` seconds, the most frequent first. */
    listHeard(): HeardSound[];
    listCandidates(cue: CueName): CandidateStatus[];
    /** What the player thinks of a sound. The same verdict again takes it back. */
    vote: (sound: string, verdict: SoundVerdict) => void;
    /** Says why, with or without a verdict. */
    comment: (sound: string, text: string) => void;
    /** Takes back what was said about the candidates of a cue. Returns how many votes that were. */
    forgetVotes(cue: CueName): number;
    /** How often each cue was set off, heard or not, for tests. */
    readonly counts: Readonly<Partial<Record<CueName, number>>>;
}

function readVolume(): number {
    const stored = localStorage.getItem(VOLUME_STORED_AS);
    const volume = stored === null ? NaN : Number(stored);
    return volume >= 0 && volume <= 100 ? volume : USUAL_VOLUME;
}

export function createGameSound(
    content: Content,
    {
        getPan,
        onVote,
    }: {
        /** Where a place in the world is on screen, from -1 on the left to 1 on the right. */
        getPan: (position: Vec2) => number;
        onVote: (sound: string, opinion: SoundOpinion) => void;
    },
): GameSound {
    let volume = readVolume();
    let isAside = false;
    const applyVolume = () => mixer.setVolume(isAside ? 0 : toLoudness(volume));
    // Nobody listens to a browser that a script controls, such as in tests and photo scenes.
    const isSilent = navigator.webdriver;
    const mixer = isSilent
        ? createSilentMixer()
        : createMixer(SOUND_FILES, { all: toLoudness(volume), music: 1 });
    const votes = createSoundVotes(localStorage, onVote);
    const voices = createVoices(CUES, mixer, votes.isOut);
    const lastHeard = createLastHeard();
    const counts: Partial<Record<CueName, number>> = {};

    // Before anything that keeps presses to itself.
    for (const type of ['pointerdown', 'keydown'] as const)
        window.addEventListener(type, () => mixer.unlock(), { capture: true });

    const now = () => performance.now() / 1000;
    let focus: Vec2 = { x: 0, y: 0 };
    /** Of the last frame, in seconds of the game. */
    let gameTime = 0;
    /** What the current frame sets off. The same list every time. */
    const calls: CueCall<CueName>[] = [];
    const createTriggers = () =>
        createSoundTriggers(content, (cue, importance, position) => {
            counts[cue] = (counts[cue] ?? 0) + 1;
            const fade = fadeByDistance(Math.hypot(position.x - focus.x, position.y - focus.y));
            if (fade === -Infinity) return;
            const pan = Math.max(-1, Math.min(1, getPan(position)));
            calls.push({ cue, importance, fade, pan });
        });
    let triggers = createTriggers();

    return {
        hear(frame, at) {
            focus = at;
            gameTime = frame.time / TICK_RATE;
            calls.length = 0;
            triggers.update(frame);
            if (calls.length > 0) lastHeard.add(voices.play(calls, now()), gameTime);
        },
        startOver() {
            triggers = createTriggers();
            lastHeard.forget();
        },
        async play(cue) {
            mixer.unlock();
            await mixer.loaded;
            const heard = voices.play([{ cue, importance: 'own', fade: 0, pan: 0 }], now());
            lastHeard.add(heard, gameTime);
            return heard.map(({ sound }) => sound).reverse();
        },
        playAlone: (cue, sound) => voices.playAlone(cue, sound, now()),
        get volume() {
            return volume;
        },
        set volume(wanted) {
            volume = wanted;
            localStorage.setItem(VOLUME_STORED_AS, `${volume}`);
            applyVolume();
        },
        setAside(isIt) {
            isAside = isIt;
            applyVolume();
        },
        listHeard: () => lastHeard.list(gameTime),
        listCandidates: (cue) =>
            CUES[cue].candidates.map((candidate) => {
                const sound = getSoundName(cue, candidate);
                const isThere = isSilent || SOUND_FILES.includes(sound);
                return { sound, isThere, ...votes.get(sound) };
            }),
        vote: (sound, verdict) => votes.toggle(sound, verdict),
        comment: (sound, text) => votes.comment(sound, text),
        forgetVotes: (cue) =>
            CUES[cue].candidates.filter((candidate) => votes.clear(getSoundName(cue, candidate)))
                .length,
        counts,
    };
}
