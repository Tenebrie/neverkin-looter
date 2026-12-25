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
const LIMITER = { threshold: -8, ratio: 20, knee: 0, attack: 0.001, release: 0.12 };

/** The room that sounds are in: how long it takes to be quiet, when its first answer comes, and how dull it is. */
const ROOM = { seconds: 0.9, delay: 0.014, falloff: 6, dullness: 0.75 };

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
 * ducked, and then through a compressor. `music` has a volume of its own and is ducked a little along
 * with them. Effects can also be heard from the `room` around them, which is off until `setRoom`. One limiter is for all, and last comes the volume, which so doesn't change the mix.
 *
 * Imports nothing, as a game test runs it by itself.
 */
export function createMixGraph(context: BaseAudioContext, volumes: { all: number; music: number }) {
    const front = new GainNode(context, { gain: toGain(MAKE_UP) });
    const rest = new GainNode(context);
    const music = new GainNode(context);
    const musicVolume = new GainNode(context, { gain: volumes.music });
    const limiter = new DynamicsCompressorNode(context, LIMITER);
    const out = new GainNode(context, { gain: volumes.all });
    const effects = new DynamicsCompressorNode(context, COMPRESSOR);
    rest.connect(front).connect(effects).connect(limiter);
    music.connect(musicVolume).connect(limiter);
    limiter.connect(out).connect(context.destination);

    let room: GainNode | undefined;
    let roomShare = 0;

    /** How much of what is asked for others are ducked, from 0 to 1. */
    let ducking = 1;

    const change = ({ gain }: GainNode, wanted: number) =>
        gain.setTargetAtTime(wanted, context.currentTime, SMOOTH_SECONDS);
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
        setVolume: (volume: number) => void change(out, volume),
        setMusicVolume: (volume: number) => void change(musicVolume, volume),
        /** Other settings than `COMPRESSOR`, and how much others are ducked, from 0 for never to 1. */
        tune(settings: Readonly<typeof COMPRESSOR>, duckingShare: number): void {
            ducking = duckingShare;
            for (const name of Object.keys(settings) as (keyof typeof settings)[])
                if (effects[name].value !== settings[name]) effects[name].value = settings[name];
        },
        /** How much of the room is heard next to the effects themselves, from 0 to 1. Costs nothing before. */
        setRoom(share: number): void {
            if (share === roomShare) return;
            roomShare = share;
            if (!room) {
                room = new GainNode(context, { gain: 0 });
                const delay = new DelayNode(context, { delayTime: ROOM.delay });
                const answer = new ConvolverNode(context, { buffer: createRoomAnswer(context) });
                effects.connect(delay).connect(answer).connect(room).connect(limiter);
            }
            change(room, share);
        },
        /** Makes everything that isn't in front quieter for a moment, by this many dB. */
        duck(by: number, seconds: number, now = context.currentTime): void {
            duckOne(rest, by * ducking, seconds, now);
            duckOne(music, by * ducking * MUSIC_SHARE, seconds, now);
        },
    };
}
