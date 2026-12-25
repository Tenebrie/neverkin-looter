/** Changes of loudness take this long, so that they don't click. */
const SMOOTH_SECONDS = 0.01;
/** How long what was ducked takes to come back. */
const RETURN_SECONDS = 0.12;
/** How much of what effects are ducked by music is, in dB for each dB. */
const MUSIC_SHARE = 0.5;
/**
 * Holds the effects together, so that many hits sound like one fight. Gentle, and slow enough that the
 * start of each hit passes as it is. Browsers make up for the loudness it takes.
 */
export const COMPRESSOR = { threshold: -18, ratio: 2, knee: 12, attack: 0.02, release: 0.15 };
/** Raises the effects to a usual loudness, as the files are quiet to leave room for peaks. In dB. */
const MAKE_UP = 2;
/** Turns the last peaks down before they would clip: 20 dB more in are 1 dB more out. */
const LIMITER = { threshold: -6, ratio: 20, knee: 0, attack: 0.001, release: 0.12 };

/** What has a volume of its own: `all` is on top of the others, and `ambience` is what a place sounds like. */
export type VolumePart = 'all' | 'effects' | 'ambience' | 'music';
/** From 0 to 1. */
export type Volumes = Record<VolumePart, number>;

/** Finished tracks are far louder than effects, so music goes in quieter by this many dB. */
const MUSIC_TRIM = -12;

/** The room that sounds are in: how long it takes to be quiet, when its first answer comes, and how dull it is. */
const ROOM = { seconds: 0.9, delay: 0.014, falloff: 6, dullness: 0.75 };
/** Below this many Hz the room is silent, as its bass would only make everything muddy. */
const ROOM_LOWS = 200;
/** What the compressor and `MAKE_UP` add to the effects themselves, which the room gets past them. In dB. */
const ROOM_MAKE_UP = 5.5;

/** What a room answers to a single click: noise that fades out and gets duller, other noise in each ear. */
function createRoomAnswer(context: BaseAudioContext): AudioBuffer {
    const { sampleRate } = context;
    const answer = new AudioBuffer({
        length: ROOM.seconds * sampleRate,
        sampleRate,
        numberOfChannels: 2,
    });
    for (let side = 0; side < 2; side++) {
        const samples = answer.getChannelData(side);
        let last = 0;
        for (let i = 0; i < samples.length; i++) {
            const part = i / samples.length;
            const dull = Math.min(0.97, ROOM.dullness + 0.25 * part);
            last = last * dull + (Math.random() * 2 - 1) * (1 - dull);
            samples[i] = last * Math.exp(-ROOM.falloff * part) * (1 - part);
        }
    }
    return answer;
}

export const toGain = (decibels: number): number => 10 ** (decibels / 20);

/**
 * The way of all sound to the player's ears. Effects go in `front`, or in the `rest`, which can be
 * ducked, and then through a compressor. `music` is ducked a little along
 * with them. Effects also go into the `room` around them, which is off until `setRoom`. Each part then has its volume. One limiter is for all, and last comes the volume of all. So no volume
 * changes how the effects are mixed.
 *
 * Imports nothing, as a game test runs it by itself.
 */
export function createMixGraph(context: BaseAudioContext, volumes: Readonly<Volumes>) {
    const front = new GainNode(context, { gain: toGain(MAKE_UP) });
    const rest = new GainNode(context);
    const music = new GainNode(context);
    /** How loud each part is at a volume of 1. */
    const trims: Readonly<Volumes> = { all: 1, effects: 1, ambience: 1, music: toGain(MUSIC_TRIM) };
    const createVolume = (part: VolumePart) =>
        new GainNode(context, { gain: volumes[part] * trims[part] });
    const levels = {
        all: createVolume('all'),
        effects: createVolume('effects'),
        ambience: createVolume('ambience'),
        music: createVolume('music'),
    };
    const ambience = new GainNode(context);
    const limiter = new DynamicsCompressorNode(context, LIMITER);
    const effects = new DynamicsCompressorNode(context, COMPRESSOR);
    rest.connect(front).connect(effects).connect(levels.effects).connect(limiter);
    music.connect(levels.music).connect(limiter);
    ambience.connect(levels.ambience).connect(limiter);
    limiter.connect(levels.all).connect(context.destination);

    let room: { input: GainNode; share: GainNode } | undefined;
    let roomShare = 0;

    /** How much of what is asked for others are ducked, from 0 to 1. */
    let ducking = 1;

    const change = ({ gain }: GainNode, wanted: number, seconds = 3 * SMOOTH_SECONDS) =>
        gain.setTargetAtTime(wanted, context.currentTime, seconds / 3);
    const duckOne = ({ gain }: GainNode, by: number, seconds: number, now: number) => {
        // A return that hasn't begun is put off.
        gain.cancelScheduledValues(now);
        gain.setTargetAtTime(toGain(by), now, SMOOTH_SECONDS / 2);
        gain.setTargetAtTime(1, now + seconds, RETURN_SECONDS / 3);
    };

    return {
        front,
        rest,
        music,
        /** What a place sounds like by itself. Nothing ducks it, as it is what everything else is heard over. */
        ambience,
        setAmbience: (volume: number) => void change(ambience, volume),
        setVolume: (part: VolumePart, volume: number, seconds?: number) =>
            void change(levels[part], volume * trims[part], seconds),
        /** Other settings than `COMPRESSOR`, and how much others are ducked, from 0 for never to 1. */
        tune(settings: Readonly<typeof COMPRESSOR>, duckingShare: number): void {
            ducking = duckingShare;
            for (const name of Object.keys(settings) as (keyof typeof settings)[])
                if (effects[name].value !== settings[name]) effects[name].value = settings[name];
        },
        /** Where each effect goes in as loud as the room hears it. Undefined while there is no room. */
        get room(): AudioNode | undefined {
            return roomShare > 0 ? room?.input : undefined;
        },
        /** How much of the room is heard next to the effects themselves, from 0 to 1. Costs nothing before. */
        setRoom(wanted: number): void {
            if (wanted === roomShare) return;
            roomShare = wanted;
            if (!room) {
                const input = new GainNode(context, { gain: toGain(ROOM_MAKE_UP) });
                const share = new GainNode(context, { gain: 0 });
                room = { input, share };
                const highs = new BiquadFilterNode(context, {
                    ...{ type: 'highpass', frequency: ROOM_LOWS },
                });
                const delay = new DelayNode(context, { delayTime: ROOM.delay });
                const answer = new ConvolverNode(context, { buffer: createRoomAnswer(context) });
                input.connect(highs).connect(delay).connect(answer);
                answer.connect(share).connect(levels.effects);
            }
            change(room.share, wanted);
        },
        /** Makes everything that isn't in front quieter for a moment, by this many dB. */
        duck(by: number, seconds: number, now = context.currentTime): void {
            duckOne(rest, by * ducking, seconds, now);
            duckOne(music, by * ducking * MUSIC_SHARE, seconds, now);
        },
    };
}
