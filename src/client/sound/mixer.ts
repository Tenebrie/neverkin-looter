import { createLoopPlayer } from './loopPlayer.ts';
import { COMPRESSOR, createMixGraph, toGain } from './mixGraph.ts';
import { tunable } from '../tuning.ts';
import type { Speaker, Voice } from './voices.ts';
import { getClarity, getRoomBoost } from './voices.ts';

/** Voices that give way, and changes of loudness, take about this long, so that they don't click. */
const SMOOTH_SECONDS = 0.01;
/** How much of a sound that doesn't start at its beginning is a fade in, from 0 to 1. It is loud there already. */
const LATE_FADE = 0.6;
/** From here up is what makes a sound bright or dull, in Hz. */
const HIGHS = 2500;
/** How far to the side a sound goes at the edge of the screen, from 0 to 1. */
const WIDTH = 0.7;

const room = tunable('sound.room', 0.5, {
    ...{ least: 0, most: 1 },
    help: 'How much of the room around them effects are heard in: 0 is none, 0.5 a street, 1 a hall',
});

const ambience = tunable('sound.ambience', 0, {
    ...{ least: -40, most: 24 },
    help: 'How much louder the sound of a place itself is, in dB. Less than 0 is quieter',
});
const ducking = tunable('sound.ducking', 1, {
    ...{ least: 0, most: 1 },
    help: 'How much warnings, slams and critical hits turn everything else down: 0 is not at all',
});
const compressor = {
    threshold: tunable('sound.threshold', COMPRESSOR.threshold, {
        ...{ least: -60, most: 0 },
        help: 'How loud effects are, in dB, before the compressor turns them down',
    }),
    ratio: tunable('sound.ratio', COMPRESSOR.ratio, {
        ...{ least: 1, most: 20 },
        help: 'How much the compressor turns down: 1 is not at all, 4 is a lot',
    }),
    knee: tunable('sound.knee', COMPRESSOR.knee, {
        ...{ least: 0, most: 40 },
        help: 'Over how many dB the compressor sets in, so that it is less sudden',
    }),
    attack: tunable('sound.attack', COMPRESSOR.attack, {
        ...{ least: 0, most: 0.2 },
        help: 'Seconds until the compressor turns down. More lets the start of hits through',
    }),
    release: tunable('sound.release', COMPRESSOR.release, {
        ...{ least: 0.01, most: 1 },
        help: 'Seconds until the compressor lets go. Too short makes the sound flutter',
    }),
};

export interface Mixer extends Speaker {
    /** Call when the player does something, as browsers allow no sound before. */
    unlock(): void;
    /** Resolves once the sounds are loaded, or at once if there are none. Never before `unlock`. */
    readonly loaded: Promise<void>;
    /** What plays on and on, by the names of the files, and how loud. All others fade out. */
    setLoops(loops: ReadonlyMap<string, number>): void;
    /** Of everything, from 0 to 1. It takes about this many seconds, or is at once. */
    setVolume(volume: number, seconds?: number): void;
    /** Of the music alone, on top of that. */
    setMusicVolume(volume: number): void;
    /** Where music goes in, once there is any. Undefined before `unlock`. */
    readonly music: AudioNode | undefined;
}

/**
 * Plays sounds with the browser's audio. Each goes through its own loudness and place, and then through
 * the mix of all, see `createMixGraph`.
 */
export function createMixer(
    sounds: readonly string[],
    volumes: { all: number; music: number },
): Mixer {
    volumes = { ...volumes };
    const buffers = new Map<string, AudioBuffer>();
    const nodes = new Map<Voice, { source: AudioBufferSourceNode; gain: GainNode }>();
    let context: AudioContext | undefined;
    let graph: ReturnType<typeof createMixGraph> | undefined;
    let loopPlayer: ReturnType<typeof createLoopPlayer> | undefined;
    let finishLoading = () => {};
    const loaded = new Promise<void>((resolve) => (finishLoading = resolve));

    const read = async (into: AudioContext, sound: string) => {
        try {
            const response = await fetch(`/sounds/${sound}.wav`);
            if (!response.ok) throw new Error(`The server says ${response.status}`);
            return await into.decodeAudioData(await response.arrayBuffer());
        } catch (error) {
            console.warn(`The sound ${sound} doesn't load:`, error);
            return undefined;
        }
    };
    const load = async (into: AudioContext, sound: string) => {
        const buffer = await read(into, sound);
        if (buffer) buffers.set(sound, buffer);
    };

    return {
        loaded,
        unlock() {
            if (sounds.length === 0) return finishLoading();
            if (!context) {
                const created = new AudioContext({ latencyHint: 'interactive' });
                context = created;
                graph = createMixGraph(created, volumes);
                loopPlayer = createLoopPlayer(created, graph.ambience, (sound) =>
                    read(created, sound),
                );
                void Promise.all(sounds.map((sound) => load(created, sound))).then(finishLoading);
            }
            // Browsers also stop it later, such as for a call.
            if (context.state !== 'running') void context.resume().catch(() => {});
        },
        setLoops(loops) {
            // Before it runs, whoever wants them asks again soon.
            if (context?.state !== 'running') return;
            graph?.setAmbience(toGain(ambience.value));
            loopPlayer?.set(loops);
        },
        setVolume(volume, seconds) {
            volumes.all = volume;
            graph?.setVolume(volume, seconds);
        },
        setMusicVolume(volume) {
            volumes.music = volume;
            graph?.setMusicVolume(volume);
        },
        get music() {
            return graph?.music;
        },
        // Before it runs, sounds would wait and then all come at once.
        getSeconds: (sound) =>
            context?.state === 'running' ? buffers.get(sound)?.duration : undefined,
        start(voice) {
            const buffer = buffers.get(voice.sound);
            if (!context || !graph || !buffer) return;
            graph.setRoom(room.value);
            const { threshold, ratio, knee, attack, release } = compressor;
            graph.tune(
                {
                    ...{ threshold: threshold.value, ratio: ratio.value, knee: knee.value },
                    ...{ attack: attack.value, release: release.value },
                },
                ducking.value,
            );
            const playbackRate = voice.rate;
            const source = new AudioBufferSourceNode(context, { buffer, playbackRate });
            const gain = new GainNode(context, { gain: toGain(voice.loudness) });
            const place = new StereoPannerNode(context, { pan: voice.pan * WIDTH });
            const tone = new BiquadFilterNode(context, {
                ...{ type: 'highshelf', frequency: HIGHS, gain: voice.tone },
            });
            source.connect(tone);
            const frequency = getClarity(voice.distance);
            const air =
                frequency === undefined
                    ? tone
                    : tone.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency }));
            air.connect(gain).connect(place);
            place.connect(voice.isInFront ? graph.front : graph.rest);
            if (graph.room) {
                const boost = toGain(getRoomBoost(voice.distance));
                place.connect(new GainNode(context, { gain: boost })).connect(graph.room);
            }
            nodes.set(voice, { source, gain });
            source.addEventListener('ended', () => {
                nodes.delete(voice);
                place.disconnect();
            });
            const at = context.currentTime + voice.waits;
            if (voice.skips > 0) {
                const seconds = (buffer.duration - voice.skips) / voice.rate;
                gain.gain.setValueAtTime(0, at);
                gain.gain.linearRampToValueAtTime(toGain(voice.loudness), at + seconds * LATE_FADE);
            }
            source.start(at, voice.skips);
        },
        change(voice) {
            const playing = nodes.get(voice);
            if (!context || !playing) return;
            const { gain } = playing.gain;
            gain.setTargetAtTime(toGain(voice.loudness), context.currentTime, SMOOTH_SECONDS / 3);
        },
        stop(voice) {
            const playing = nodes.get(voice);
            if (!context || !playing) return;
            const { currentTime } = context;
            playing.gain.gain.setTargetAtTime(0, currentTime, SMOOTH_SECONDS / 3);
            playing.source.stop(currentTime + 2 * SMOOTH_SECONDS);
        },
        duck: (by, seconds) => graph?.duck(by, seconds),
    };
}

/** For browsers that nobody listens to, such as those of tests. Everything else goes on as usual. */
export const createSilentMixer = (): Mixer => ({
    loaded: Promise.resolve(),
    music: undefined,
    unlock() {},
    setLoops() {},
    setVolume() {},
    setMusicVolume() {},
    getSeconds: () => 0.3,
    start() {},
    change() {},
    stop() {},
    duck() {},
});
