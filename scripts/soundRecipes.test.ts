import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { AMBIENCE_SOUNDS } from '../src/client/sound/ambienceLayers.ts';
import { CUE_NAMES, CUES } from '../src/client/sound/cues.ts';
import type { Sound } from './soundFile.ts';
import { GAME_RATE } from './soundFile.ts';
import { changeHighs, cutAbove, getLoudness, mixParts, RECIPES } from './soundRecipes.ts';

const bought = JSON.parse(
    readFileSync(new URL('../docs/boughtSounds.json', import.meta.url), 'utf8'),
) as Record<string, { rejected?: string }>;

it('has every sound of the game from what was bought, and uses all of that but the rejected', () => {
    const used = CUE_NAMES.flatMap((cue): readonly string[] => CUES[cue].candidates);
    expect(used).toEqual(expect.arrayContaining(Object.keys(RECIPES)));
    const raw = used.flatMap((name) => RECIPES[name]?.map((part) => part.raw) ?? [name]);
    const good = Object.keys(bought).filter((name) => bought[name]?.rejected === undefined);
    expect([...new Set([...raw, ...AMBIENCE_SOUNDS])].sort()).toEqual(good.sort());
});

/** Silence, then a tone, at a rate of its own. */
const createTone = (silence: number, seconds: number): Sound => ({
    rate: 24_000,
    channels: [
        Float32Array.from({ length: (silence + seconds) * 24_000 }, (_, index) =>
            index < silence * 24_000 ? 0 : 0.5 * Math.sin(index / 5),
        ),
    ],
});

it('lays parts over each other from where they are heard, each cut and as loud as it says', () => {
    const { rate, channels } = mixParts(
        [
            { raw: 'long', cut: { from: 0.4, seconds: 0.2 } },
            { raw: 'short', at: 0.3, loudness: -6 },
        ],
        (raw) => (raw === 'long' ? createTone(0.5, 2) : createTone(0.2, 0.1)),
    );
    expect(rate).toBe(GAME_RATE);
    expect(channels).toHaveLength(2);
    const getPeak = (from: number, to: number) =>
        Math.max(...(channels[0]?.slice(from * rate, to * rate).map(Math.abs) ?? []));
    const [first, second] = [getPeak(0, 0.1), getPeak(0.3, 0.4)];
    expect(first).toBeGreaterThan(0);
    expect(getPeak(0.15, 0.28)).toBe(0);
    expect(second / first).toBeCloseTo(0.5, 1);
});

it('plays a part higher and so shorter, and fades it out', () => {
    const read = () => createTone(0, 1);
    const [plain, higher, faded] = [{}, { note: 12 }, { fade: 0.5 }].map((change) => {
        const [samples] = mixParts([{ raw: 'tone', ...change }], read).channels;
        return samples ?? new Float32Array();
    }) as [Float32Array, Float32Array, Float32Array];
    expect(higher.length / plain.length).toBeCloseTo(0.5, 1);
    const getEnd = (samples: Float32Array) =>
        Math.max(...samples.slice(-9600, -4800).map(Math.abs));
    expect(getEnd(faded) / getEnd(plain)).toBeLessThan(0.5);
});

it('makes highs quieter and leaves lows alone', () => {
    const measure = (hertz: number) => {
        const samples = Float32Array.from({ length: 48_000 }, (_, index) =>
            Math.sin((index / 48_000) * 2 * Math.PI * hertz),
        );
        const [changed = samples] = changeHighs({ rate: 48_000, channels: [samples] }, -6).channels;
        return Math.max(...changed.slice(24_000).map(Math.abs));
    };
    expect(measure(100)).toBeCloseTo(1, 1);
    expect(measure(10_000)).toBeCloseTo(0.5, 1);
});

it('cuts away what is higher than told', () => {
    const measure = (hertz: number) => {
        const samples = Float32Array.from({ length: 48_000 }, (_, index) =>
            Math.sin((index / 48_000) * 2 * Math.PI * hertz),
        );
        const [cut = samples] = cutAbove({ rate: 48_000, channels: [samples] }, 3000).channels;
        return Math.max(...cut.slice(24_000).map(Math.abs));
    };
    expect(measure(200)).toBeCloseTo(1, 1);
    expect(measure(12_000)).toBeLessThan(0.06);
});

it('is as loud as its loudest part', () => {
    expect(
        getLoudness([
            { raw: 'a', loudness: -9 },
            { raw: 'b', loudness: -4 },
        ]),
    ).toBe(-4);
    expect(getLoudness([{ raw: 'a' }, { raw: 'b', loudness: -4 }])).toBe(0);
});
