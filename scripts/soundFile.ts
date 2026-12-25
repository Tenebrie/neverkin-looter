// Reads and writes WAV files, and makes bought sounds ready for the game: without the silence before
// them, at one sampling rate, and equally loud. Everything here is numbers, so it needs no ears.

/** One list of samples from -1 to 1 for each channel. */
export interface Sound {
    rate: number;
    channels: readonly Float32Array[];
}

/** What every sound of the game has. */
export const GAME_RATE = 48_000;
/** How loud the loudest 50 ms of every sound are, in dB. Low enough that few peaks get in the way. */
export const GAME_LOUDNESS = -24;
/** No sample goes beyond this, in dB. */
export const GAME_PEAK = -1;

const LOUDEST_SECONDS = 0.05;
/** This many samples in a row at this height or beyond were cut off there. */
const CLIPPED = { level: 0.9999, row: 3 };
/** Compared with its loudest moment, where a sound begins and where nobody hears it any more. */
const AUDIBLE = { start: 0.05, end: 0.01 };
/** Kept around what is audible, faded in and out. */
const FADE_SECONDS = { start: 0.002, end: 0.02 };
/** A sudden sound begins this long before it first gets this strong, compared with its loudest moment. */
const SUDDEN = { seconds: 0.012, strength: 0.5 };
/** How many zero crossings of the filter there are on each side of a sample, when resampling. */
const FILTER_WIDTH = 24;
/** The part of the frequencies that survives resampling, up to the highest possible one. */
const FILTER_PASS = 0.94;

const PCM = 1;
const FLOAT = 3;
const EXTENSIBLE = 0xfffe;

export const toDecibels = (value: number): number =>
    value > 0 ? 20 * Math.log10(value) : -Infinity;
const fromDecibels = (decibels: number): number => 10 ** (decibels / 20);

/** Reads whole numbers of 8 to 32 bits, and floats. Throws if it is anything else. */
export function readWav(bytes: Buffer): Sound {
    if (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WAVE')
        throw new Error('It is not a WAV file');
    let format: { tag: number; count: number; rate: number; bits: number } | undefined;
    let data: Buffer | undefined;
    for (let at = 12; at + 8 <= bytes.length;) {
        const id = bytes.toString('latin1', at, at + 4);
        const size = bytes.readUInt32LE(at + 4);
        const start = at + 8;
        if (id === 'fmt ') {
            const tag = bytes.readUInt16LE(start);
            format = {
                // Then the real one comes later.
                tag: tag === EXTENSIBLE ? bytes.readUInt16LE(start + 24) : tag,
                count: bytes.readUInt16LE(start + 2),
                rate: bytes.readUInt32LE(start + 4),
                bits: bytes.readUInt16LE(start + 14),
            };
        }
        if (id === 'data') data = bytes.subarray(start, start + size);
        at = start + size + (size % 2);
    }
    if (!format || !data) throw new Error('It has no sound in it');
    const { tag, count, rate, bits } = format;
    const width = bits / 8;
    const isKnown = (tag === PCM && [1, 2, 3, 4].includes(width)) || (tag === FLOAT && width === 4);
    if (!isKnown || count === 0) throw new Error(`Its format is unknown: ${tag} with ${bits} bits`);
    const samples = data;
    const read = (at: number) => {
        if (tag === FLOAT) return samples.readFloatLE(at);
        // The smallest ones have no sign.
        if (width === 1) return (samples.readUInt8(at) - 128) / 128;
        return samples.readIntLE(at, width) / 2 ** (bits - 1);
    };
    const length = Math.floor(samples.length / width / count);
    const channels = Array.from({ length: count }, (_, channel) =>
        Float32Array.from({ length }, (_, index) => read((index * count + channel) * width)),
    );
    return { rate, channels };
}

/** With 16 bits, which every browser reads. */
export function writeWav({ rate, channels }: Sound): Buffer {
    const count = channels.length;
    const length = channels[0]?.length ?? 0;
    const size = length * count * 2;
    const bytes = Buffer.alloc(44 + size);
    bytes.write('RIFF', 0, 'latin1');
    bytes.writeUInt32LE(36 + size, 4);
    bytes.write('WAVEfmt ', 8, 'latin1');
    bytes.writeUInt32LE(16, 16);
    bytes.writeUInt16LE(PCM, 20);
    bytes.writeUInt16LE(count, 22);
    bytes.writeUInt32LE(rate, 24);
    bytes.writeUInt32LE(rate * count * 2, 28);
    bytes.writeUInt16LE(count * 2, 32);
    bytes.writeUInt16LE(16, 34);
    bytes.write('data', 36, 'latin1');
    bytes.writeUInt32LE(size, 40);
    channels.forEach((samples, channel) =>
        samples.forEach((value, index) => {
            const whole = Math.round(Math.max(-1, Math.min(1, value)) * 32767);
            bytes.writeInt16LE(whole, 44 + (index * count + channel) * 2);
        }),
    );
    return bytes;
}

/** The root of the mean power of all channels, from one sample to another. */
function measurePower({ channels }: Sound, from: number, to: number): number {
    let sum = 0;
    for (const samples of channels)
        for (let index = from; index < to; index++) sum += (samples[index] ?? 0) ** 2;
    return Math.sqrt(sum / Math.max(1, (to - from) * channels.length));
}

/** How loud the loudest 50 ms are, in dB. Of a shorter sound, all of it. */
export function measureLoudness(sound: Sound): number {
    const length = sound.channels[0]?.length ?? 0;
    const size = Math.min(length, Math.round(sound.rate * LOUDEST_SECONDS));
    const step = Math.max(1, Math.round(size / 10));
    let loudest = 0;
    for (let from = 0; from + size <= length; from += step)
        loudest = Math.max(loudest, measurePower(sound, from, from + size));
    return toDecibels(loudest);
}

/** The highest sample, in dB. */
export function measurePeak({ channels }: Sound): number {
    let peak = 0;
    for (const samples of channels)
        for (const value of samples) peak = Math.max(peak, Math.abs(value));
    return toDecibels(peak);
}

/**
 * Whether its peaks were cut off, which sounds compressed and harsh, and can't be repaired: several
 * samples in a row as high as samples go.
 */
export const isClipped = ({ channels }: Sound): boolean =>
    channels.some((samples) => {
        let row = 0;
        return samples.some((value) => {
            row = Math.abs(value) >= CLIPPED.level ? row + 1 : 0;
            return row >= CLIPPED.row;
        });
    });

/**
 * Without the silence before it and what nobody hears after it, and with short fades instead. A sudden
 * one also loses what leads up to it, or else a hit would be heard after it is seen.
 */
export function trim(sound: Sound, isSudden = false): Sound {
    const { rate, channels } = sound;
    const length = channels[0]?.length ?? 0;
    const step = Math.max(1, Math.round(rate / 1000));
    const powers = Array.from({ length: Math.ceil(length / step) }, (_, index) =>
        measurePower(sound, index * step, Math.min(length, (index + 1) * step)),
    );
    const loudest = powers.reduce((most, power) => Math.max(most, power), 0);
    if (loudest === 0) throw new Error('It is silent');
    const [fadeIn, fadeOut] = [FADE_SECONDS.start, FADE_SECONDS.end].map((seconds) =>
        Math.round(seconds * rate),
    ) as [number, number];
    const heard = powers.findIndex((power) => power >= loudest * AUDIBLE.start) * step;
    const strong = powers.findIndex((power) => power >= loudest * SUDDEN.strength) * step;
    const first = isSudden ? Math.max(heard, strong - Math.round(SUDDEN.seconds * rate)) : heard;
    const last = (powers.findLastIndex((power) => power >= loudest * AUDIBLE.end) + 1) * step;
    const [from, to] = [Math.max(0, first - fadeIn), Math.min(length, last + fadeOut)];
    return {
        rate,
        channels: channels.map((samples) =>
            samples.slice(from, to).map((value, index) => {
                const start = Math.min(1, index / fadeIn);
                const end = Math.min(1, (to - from - 1 - index) / fadeOut);
                return value * start * end;
            }),
        ),
    };
}

const findDivisor = (a: number, b: number): number => (b === 0 ? a : findDivisor(b, a % b));

/** At another sampling rate. What the new one can't hold is filtered out, rather than folded back. */
export function resample({ rate, channels }: Sound, wanted: number): Sound {
    if (rate === wanted) return { rate, channels };
    const divisor = findDivisor(rate, wanted);
    const [up, down] = [wanted / divisor, rate / divisor];
    const pass = Math.min(1, wanted / rate) * FILTER_PASS;
    const reach = Math.ceil(FILTER_WIDTH / pass);
    // New samples lie at only so many different places between two old ones.
    const filters = Array.from({ length: up }, (_, phase) => {
        const weights = Float64Array.from({ length: 2 * reach }, (_, index) => {
            const x = index - reach + 1 - phase / up;
            const turn = Math.PI * pass * x;
            const wave = x === 0 ? 1 : Math.sin(turn) / turn;
            return wave * Math.cos((Math.PI * x) / (2 * reach)) ** 2;
        });
        const sum = weights.reduce((total, weight) => total + weight, 0);
        return weights.map((weight) => weight / sum);
    });
    return {
        rate: wanted,
        channels: channels.map((samples) => {
            const length = Math.ceil((samples.length * up) / down);
            return Float32Array.from({ length }, (_, index) => {
                const start = Math.floor((index * down) / up) - reach + 1;
                const weights = filters[(index * down) % up] ?? [];
                let sum = 0;
                for (let at = 0; at < weights.length; at++)
                    sum += (samples[start + at] ?? 0) * (weights[at] ?? 0);
                return sum;
            });
        }),
    };
}

/** By this many dB. */
export function changeLoudness({ rate, channels }: Sound, decibels: number): Sound {
    const gain = fromDecibels(decibels);
    return { rate, channels: channels.map((samples) => samples.map((value) => value * gain)) };
}

/**
 * As loud as every other, by its loudest 50 ms. One whose peaks are too high for that stays a little
 * quieter, rather than being clipped.
 */
export function level(sound: Sound): Sound {
    const wanted = GAME_LOUDNESS - measureLoudness(sound);
    const possible = GAME_PEAK - measurePeak(sound);
    return changeLoudness(sound, Math.min(wanted, possible));
}

/** How long the end of a loop fades into its beginning, in seconds, so that nobody hears where it starts over. */
const SEAM_SECONDS = 3;
/** Loops are at most this long, as they stay in memory while they play. */
const LOOP_SECONDS = 24;

/** Where the calmest stretch of this many samples begins. Whatever stands out would come round again and again. */
function findCalmest({ rate, channels }: Sound, count: number): number {
    const samples = channels[0] ?? new Float32Array();
    const peaks = Array.from({ length: Math.ceil(samples.length / rate) }, (_, second) =>
        samples
            .subarray(second * rate, (second + 1) * rate)
            .reduce((most, value) => Math.max(most, Math.abs(value)), 0),
    );
    const seconds = Math.ceil(count / rate);
    let best = { from: 0, peak: Infinity };
    for (let from = 0; from * rate + count <= samples.length; from++) {
        const peak = Math.max(...peaks.slice(from, from + seconds));
        if (peak < best.peak) best = { from, peak };
    }
    return best.from * rate;
}

/** Makes a loop of a recording that goes on for a while, as loud on average as other sounds are at their loudest. */
export function makeLoop(sound: Sound): Sound {
    if (isClipped(sound)) throw new Error('It is clipped: its peaks are cut off');
    const whole = widen(sound);
    const length = whole.channels[0]?.length ?? 0;
    const seam = Math.floor(Math.min(SEAM_SECONDS * whole.rate, length / 4));
    const count = Math.min(length - seam, LOOP_SECONDS * whole.rate);
    const from = findCalmest(whole, count + seam);
    // What comes after the end fades out over the beginning.
    const channels = whole.channels.map((samples) =>
        samples.slice(from, from + count).map((value, index) => {
            if (index >= seam) return value;
            const angle = ((index / seam) * Math.PI) / 2;
            return value * Math.sin(angle) + (samples[from + count + index] ?? 0) * Math.cos(angle);
        }),
    );
    const ready = resample({ rate: whole.rate, channels }, GAME_RATE);
    const power = ready.channels.reduce(
        (sum, samples) => sum + samples.reduce((all, value) => all + value * value, 0),
        0,
    );
    const average = power / ready.channels.length / (ready.channels[0]?.length ?? 1);
    const wanted = GAME_LOUDNESS - toDecibels(Math.sqrt(average));
    return changeLoudness(ready, Math.min(wanted, GAME_PEAK - measurePeak(ready)));
}

/** Always with two channels, as browsers play a single one more quietly. */
const widen = ({ rate, channels }: Sound): Sound => {
    const [left, right = left] = channels;
    if (!left || !right) throw new Error('It has no channels');
    return { rate, channels: [left, right] };
};

/**
 * Everything that a bought sound needs. Resampling can raise peaks, so levelling comes last. Throws if
 * it can't be used.
 */
export function makeGameReady(sound: Sound, isSudden = false): Sound {
    if (isClipped(sound)) throw new Error('It is clipped: its peaks are cut off');
    return level(resample(trim(widen(sound), isSudden), GAME_RATE));
}
