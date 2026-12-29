import type { SoundOpinion, SoundVerdict } from '../../net/protocol.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import type { Vec2 } from '../../sim/world.ts';
import { createAmbience } from './ambience.ts';
import type { CueName } from './cues.ts';
import { CUES } from './cues.ts';
import type { HeardSound } from './lastHeard.ts';
import { createMusic } from './music.ts';
import { createLastHeard } from './lastHeard.ts';
import type { Aside, VolumeControl } from './pageMixer.ts';
import { createPageMixer } from './pageMixer.ts';
import type { HeardFrame } from './soundTriggers.ts';
import { createSoundTriggers } from './soundTriggers.ts';
import { createSoundVotes, isAboutVotes } from './soundVotes.ts';
import type { CueCall } from './voices.ts';
import { createTriedCues, SOUND_DRAFT } from './triedCues.ts';
import { createVoices, fadeByDistance } from './voices.ts';

/** Where a candidate stands: whether its file is there, and what the player thinks of it. */
export interface CandidateStatus extends SoundOpinion {
    sound: string;
    isThere: boolean;
}

/** All that is heard of the game. */
export interface GameSound extends VolumeControl {
    /** Call once for every frame that is shown, with where the camera looks. */
    hear(frame: HeardFrame, focus: Vec2): void;
    /** For another world, whose ids mean something else. */
    startOver(): void;
    /** Plays a cue as if we had set it off, for tests. Resolves with the names of what is heard. */
    play(cue: CueName): Promise<string[]>;
    /** Plays one sound of a cue on its own, to be sure which one it is. */
    playAlone(cue: CueName, sound: string): void;
    /** Plays a cue of something that we did in a menu, right where we are. */
    playOwn(cue: CueName): void;
    /** Fades out what the player shouldn't hear now, such as all of it at the card table. */
    setAside(aside: Aside): void;
    /** What was heard in the last `HEARD_WITHIN` seconds, the most frequent first. */
    listHeard(): HeardSound[];
    listCandidates(cue: CueName): CandidateStatus[];
    /** What the player thinks of a sound. The same verdict again takes it back. */
    vote: (sound: string, verdict: SoundVerdict) => void;
    /** Says why, with or without a verdict. */
    comment: (sound: string, text: string) => void;
    /** How often each cue was set off, heard or not, for tests. */
    readonly counts: Readonly<Partial<Record<CueName, number>>>;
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
    const page = createPageMixer();
    const { mixer } = page;
    const votes = createSoundVotes(localStorage, onVote);
    const { cues, update: tryDraft } = createTriedCues(CUES, localStorage);
    const voices = createVoices(cues, mixer, votes.isOut);
    const lastHeard = createLastHeard();
    const counts: Partial<Record<CueName, number>> = {};

    // Votes given on the page of the sound library count here at once, and so do its sliders.
    window.addEventListener('storage', ({ key }) => {
        if (key === null || key === SOUND_DRAFT) tryDraft();
        if (isAboutVotes(key)) votes.reload();
    });

    const now = () => performance.now() / 1000;
    let focus: Vec2 = { x: 0, y: 0 };
    /** Of the last frame, in seconds of the game. */
    let gameTime = 0;
    /** What the current frame sets off. The same list every time. */
    const calls: CueCall<CueName>[] = [];
    const createTriggers = () =>
        createSoundTriggers(
            content,
            (cue, importance, position, { note, softer = 0, highs, lasts, about } = {}) => {
                counts[cue] = (counts[cue] ?? 0) + 1;
                const distance = Math.hypot(position.x - focus.x, position.y - focus.y);
                const fade = fadeByDistance(distance);
                if (fade === -Infinity) return;
                const pan = Math.max(-1, Math.min(1, getPan(position)));
                calls.push({
                    cue,
                    importance,
                    fade: fade - softer,
                    distance,
                    pan,
                    note,
                    highs,
                    lasts,
                    about,
                });
            },
            CUES,
            (about) => voices.hush(about),
        );
    let triggers = createTriggers();
    const music = createMusic(content, () => mixer.music);
    const ambience = createAmbience(content, (loops) => mixer.setLoops(loops));
    // Nothing is shown then, so nothing would change either.
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) ambience.rest();
    });

    return {
        hear(frame, at) {
            focus = at;
            gameTime = frame.time / TICK_RATE;
            calls.length = 0;
            triggers.update(frame);
            ambience.update(frame.rift, at, now());
            music.update(frame.actors, frame.events, gameTime);
            if (calls.length > 0) lastHeard.add(voices.play(calls, now()), gameTime);
        },
        startOver() {
            triggers = createTriggers();
            ambience.rest();
            lastHeard.forget();
        },
        async play(cue) {
            mixer.unlock();
            await mixer.loaded;
            const heard = voices.play([{ cue, importance: 'own', fade: 0, pan: 0 }], now());
            lastHeard.add(heard, gameTime);
            return heard.map(({ sound }) => sound).reverse();
        },
        playOwn(cue) {
            counts[cue] = (counts[cue] ?? 0) + 1;
            const heard = voices.play([{ cue, importance: 'own', fade: 0, pan: 0 }], now());
            lastHeard.add(heard, gameTime);
        },
        playAlone: (cue, sound) => voices.playAlone(cue, sound, now()),
        getVolume: (part) => page.getVolume(part),
        setVolume: (part, percent) => page.setVolume(part, percent),
        setAside: (aside) => page.setAside(aside),
        listHeard: () => lastHeard.list(gameTime),
        listCandidates: (cue) =>
            CUES[cue].candidates.map((sound) => ({
                ...{ sound, isThere: page.isThere(sound) },
                ...votes.get(sound),
            })),
        vote: (sound, verdict) => votes.toggle(sound, verdict),
        comment: (sound, text) => votes.comment(sound, text),
        counts,
    };
}
