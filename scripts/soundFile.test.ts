import { describe, expect, it } from 'vitest';
import type { Sound } from './soundFile.ts';
import {
    GAME_LOUDNESS,
    GAME_PEAK,
    GAME_RATE,
    isClipped,
    level,
    makeGameReady,
    measureLoudness,
    measurePeak,
    readWav,
    makeLoop,
    resample,
    trim,
    writeWav,
} from './soundFile.ts';

/** A tone between two stretches of silence, in seconds. */
function createTone({
    rate = GAME_RATE,
    pitch = 440,
    volume = 0.5,
    silence = 0,
    seconds = 0.2,
    tail = 0,
}): Sound {
    const [from, to] = [silence * rate, (silence + seconds) * rate];
    const length = Math.round((silence + seconds + tail) * rate);
    const samples = Float32Array.from({ length }, (_, index) =>
        index >= from && index < to
            ? volume * Math.sin((2 * Math.PI * pitch * (index - from)) / rate)
            : 0,
    );
    return { rate, channels: [samples] };
}

const change = (
    { rate, channels }: Sound,
    by: (value: number, index: number) => number,
): Sound => ({
    rate,
    channels: channels.map((samples) => samples.map(by)),
});

const getSeconds = ({ rate, channels }: Sound) => (channels[0]?.length ?? 0) / rate;

/** How much of a pitch is in it, as the volume of a tone. */
function measurePitch({ rate, channels }: Sound, pitch: number): number {
    const samples = channels[0] ?? new Float32Array();
    let [real, imaginary] = [0, 0];
    samples.forEach((value, index) => {
        const turn = (2 * Math.PI * pitch * index) / rate;
        real += value * Math.cos(turn);
        imaginary += value * Math.sin(turn);
    });
    return (2 * Math.hypot(real, imaginary)) / samples.length;
}

/** A WAV file as others write them: with a chunk of notes first, and any number of bits. */
function createFile(values: readonly number[], bits: 8 | 24 | 32, isExtensible = false): Buffer {
    const width = bits / 8;
    const format = Buffer.alloc(isExtensible ? 40 : 16);
    const tag = bits === 32 ? 3 : 1;
    format.writeUInt16LE(isExtensible ? 0xfffe : tag, 0);
    format.writeUInt16LE(1, 2);
    format.writeUInt32LE(96_000, 4);
    format.writeUInt32LE(96_000 * width, 8);
    format.writeUInt16LE(width, 12);
    format.writeUInt16LE(bits, 14);
    if (isExtensible) format.writeUInt16LE(tag, 24);
    const data = Buffer.alloc(values.length * width);
    values.forEach((value, index) => {
        if (bits === 32) data.writeFloatLE(value, index * width);
        else if (bits === 8) data.writeUInt8(Math.round(value * 127) + 128, index);
        else data.writeIntLE(Math.round(value * (2 ** 23 - 1)), index * width, width);
    });
    const chunk = (id: string, body: Buffer) => {
        const head = Buffer.alloc(8);
        head.write(id, 'latin1');
        head.writeUInt32LE(body.length, 4);
        return Buffer.concat([head, body, Buffer.alloc(body.length % 2)]);
    };
    const chunks = [chunk('LIST', Buffer.from('odd')), chunk('fmt ', format), chunk('data', data)];
    return chunk('RIFF', Buffer.concat([Buffer.from('WAVE'), ...chunks]));
}

describe('files', () => {
    it.each([
        [8, false],
        [24, false],
        [24, true],
        [32, false],
        [32, true],
    ] as const)('are read with %i bits, extensible: %s', (bits, isExtensible) => {
        const values = [0, 0.5, -0.5, 1, -1];
        const { rate, channels } = readWav(createFile(values, bits, isExtensible));
        expect(rate).toBe(96_000);
        expect(channels).toHaveLength(1);
        values.forEach((value, index) => expect(channels[0]?.[index]).toBeCloseTo(value, 1));
    });

    it('come back as they were written, with both channels', () => {
        const left = Float32Array.from([0, 0.25, -1]);
        const right = Float32Array.from([1, -0.25, 0]);
        const { rate, channels } = readWav(writeWav({ rate: 44_100, channels: [left, right] }));
        expect(rate).toBe(44_100);
        [left, right].forEach((samples, channel) =>
            samples.forEach((value, index) =>
                expect(channels[channel]?.[index]).toBeCloseTo(value, 3),
            ),
        );
    });

    it('are refused if they are something else', () => {
        expect(() => readWav(Buffer.from('an mp3, or half a download'))).toThrow('not a WAV');
        expect(() => readWav(Buffer.from('RIFF....WAVE'))).toThrow('no sound');
    });
});

describe('clipping', () => {
    const cutOff = (volume: number) =>
        change(createTone({ volume }), (value) => Math.max(-1, Math.min(1, value)));

    it('is found where peaks are cut off, and such a sound is refused', () => {
        const clipped = cutOff(1.5);
        expect(isClipped(clipped)).toBe(true);
        expect(() => makeGameReady(clipped)).toThrow('clipped');
        // Also from a file, and in one channel only.
        const [samples = new Float32Array()] = clipped.channels;
        const quiet = samples.map((value) => value / 2);
        const file = writeWav({ rate: GAME_RATE, channels: [quiet, samples] });
        expect(isClipped(readWav(file))).toBe(true);
    });

    it('is not a loud sound whose peaks are whole', () => {
        expect(isClipped(cutOff(0.99))).toBe(false);
        const touching = Float32Array.from([0, 1, 1, 0, -1, -1, 0]);
        expect(isClipped({ rate: GAME_RATE, channels: [touching] })).toBe(false);
    });
});

describe('trimming', () => {
    it('takes away the silence before and after, and fades', () => {
        const trimmed = trim(createTone({ silence: 0.07, seconds: 0.2, tail: 1 }));
        expect(getSeconds(trimmed)).toBeGreaterThan(0.2);
        expect(getSeconds(trimmed)).toBeLessThan(0.23);
        const [samples] = trimmed.channels;
        expect(samples?.[0]).toBeCloseTo(0, 5);
        expect(samples?.at(-1)).toBeCloseTo(0, 5);
    });

    it('takes faint noise for silence, but keeps a quiet end', () => {
        const tone = createTone({ silence: 0.1, seconds: 0.1, tail: 0.4 });
        // A tail at a tenth for 0.2 s, and hiss all along.
        const noisy = change(tone, (value, index) => {
            const isTail = index > 0.2 * GAME_RATE && index < 0.4 * GAME_RATE;
            return value + (isTail ? 0.05 * Math.sin(index / 10) : 0) + 0.0005 * (index % 2);
        });
        const seconds = getSeconds(trim(noisy));
        expect(seconds).toBeGreaterThan(0.29);
        expect(seconds).toBeLessThan(0.33);
    });

    it('refuses silence', () => {
        expect(() => trim(createTone({ volume: 0 }))).toThrow('silent');
    });
});

describe('resampling', () => {
    it.each([44_100, 96_000, 192_000])('keeps a tone from %i Hz as it was', (rate) => {
        const made = resample(createTone({ rate, pitch: 1000 }), GAME_RATE);
        expect(made.rate).toBe(GAME_RATE);
        expect(getSeconds(made)).toBeCloseTo(0.2, 3);
        expect(measurePitch(made, 1000)).toBeCloseTo(0.5, 2);
    });

    it('drops what is too high, rather than folding it back', () => {
        const made = resample(createTone({ rate: 96_000, pitch: 40_000 }), GAME_RATE);
        // Without the ends, where a tone that starts at once has all pitches.
        const middle = made.channels.map((samples) => samples.slice(500, -500));
        expect(measurePeak({ ...made, channels: middle })).toBeLessThan(-60);
    });
});

describe('levelling', () => {
    it('makes a quiet and a loud sound the same', () => {
        for (const volume of [0.01, 0.9])
            expect(measureLoudness(level(createTone({ volume })))).toBeCloseTo(GAME_LOUDNESS, 1);
    });

    it('goes by the loudest moment, not by how long it lasts', () => {
        const short = measureLoudness(createTone({ seconds: 0.06, tail: 2 }));
        expect(short).toBeCloseTo(measureLoudness(createTone({ seconds: 2 })), 1);
    });

    it('turns all of a sound with high peaks down, rather than cutting them off', () => {
        const spike = [0.1, 0.3, 0.5, 0.3, 0.1];
        const samples = Float32Array.from({ length: 4800 }, (_, index) => spike[index - 99] ?? 0);
        const made = level({ rate: GAME_RATE, channels: [samples] });
        expect(measurePeak(made)).toBeCloseTo(GAME_PEAK, 3);
        expect(measureLoudness(made)).toBeLessThan(GAME_LOUDNESS);
        // The same shape.
        const [levelled = new Float32Array()] = made.channels;
        const top = levelled[101] ?? 0;
        spike.forEach((value, index) =>
            expect((levelled[99 + index] ?? 0) / top).toBeCloseTo(value / 0.5, 5),
        );
    });
});

it('makes a late, quiet sound of one channel ready for the game', () => {
    const ready = makeGameReady(
        createTone({ rate: 192_000, silence: 0.13, volume: 0.02, tail: 0.5 }),
    );
    expect(ready.rate).toBe(GAME_RATE);
    expect(ready.channels).toHaveLength(2);
    expect(getSeconds(ready)).toBeLessThan(0.23);
    expect(measureLoudness(ready)).toBeCloseTo(GAME_LOUDNESS, 0);
});

it('cuts away what leads up to a sudden sound, and leaves it to others', () => {
    // A tone that swells quietly for 0.15 s, and then strikes.
    const tone = createTone({ seconds: 0.4 });
    const swelling = change(tone, (value, index) => (index < 0.15 * GAME_RATE ? 0.2 : 1) * value);
    expect(getSeconds(trim(swelling, true))).toBeCloseTo(0.26, 1);
    expect(getSeconds(trim(swelling))).toBeCloseTo(0.4, 1);
});

it('makes a loop whose end goes on where it begins', () => {
    // A tone that doesn't fit into the loop a whole number of times, and gets louder.
    const samples = Float32Array.from(
        { length: 48_000 * 10 },
        (_, index) => (0.1 + index / 1e7) * Math.sin(index / 37.3),
    );
    const { channels } = makeLoop({ rate: 48_000, channels: [samples] });
    const [left = samples] = channels;
    expect(channels).toHaveLength(2);
    expect(left.length).toBeLessThan(samples.length);
    const steepest = Math.max(
        ...left.slice(1, 9000).map((value, i) => Math.abs(value - (left[i] ?? 0))),
    );
    expect(Math.abs((left[0] ?? 0) - (left.at(-1) ?? 0))).toBeLessThanOrEqual(steepest * 1.5);
});

it('makes loops of the calmest stretch, as a knock would come round every time', () => {
    const samples = Float32Array.from({ length: 1000 * 60 }, (_, index) =>
        index === 5000 ? 0.9 : 0.1 * Math.sin(index / 3),
    );
    const [left = samples] = makeLoop({ rate: 1000, channels: [samples] }).channels;
    const getPeak = (from: number) =>
        left
            .slice(from * 48_000, (from + 9) * 48_000)
            .reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    const [peak, later] = [getPeak(0), getPeak(9)];
    expect(peak / later).toBeCloseTo(1, 1);
});
