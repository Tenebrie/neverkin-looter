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
const COMPRESSOR = { threshold: -18, ratio: 2, knee: 12, attack: 0.02, release: 0.15 };
/** Raises the effects to a usual loudness, as the files are quiet to leave room for peaks. In dB. */
const MAKE_UP = 2;
/** Turns the last peaks down before they would clip: 20 dB more in are 1 dB more out. */
const LIMITER = { threshold: -8, ratio: 20, knee: 0, attack: 0.001, release: 0.12 };

export const toGain = (decibels: number): number => 10 ** (decibels / 20);

/**
 * The way of all sound to the player's ears. Effects go in `front`, or in the `rest`, which can be
 * ducked, and then through a compressor. `music` has a volume of its own and is ducked a little along
 * with them. One limiter is for all, and last comes the volume, which so doesn't change the mix.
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
    rest.connect(front).connect(new DynamicsCompressorNode(context, COMPRESSOR)).connect(limiter);
    music.connect(musicVolume).connect(limiter);
    limiter.connect(out).connect(context.destination);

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
        /** Makes everything that isn't in front quieter for a moment, by this many dB. */
        duck(by: number, seconds: number, now = context.currentTime): void {
            duckOne(rest, by, seconds, now);
            duckOne(music, by * MUSIC_SHARE, seconds, now);
        },
    };
}
