import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CUE_NAMES, CUES, getSoundName } from '../src/client/sound/cues.ts';
import type { Sound } from './soundFile.ts';
import { GAME_RATE } from './soundFile.ts';
import { mixParts, RECIPES } from './soundRecipes.ts';

const bought = JSON.parse(
    readFileSync(new URL('../docs/boughtSounds.json', import.meta.url), 'utf8'),
) as Record<string, { rejected?: string }>;

it('has every sound of the game from what was bought, and uses all of that but the rejected', () => {
    const used = CUE_NAMES.flatMap((cue) =>
        CUES[cue].candidates.map((candidate) => getSoundName(cue, candidate)),
    );
    expect(used).toEqual(expect.arrayContaining(Object.keys(RECIPES)));
    const raw = used.flatMap((name) => RECIPES[name]?.map((part) => part.raw) ?? [name]);
    const good = Object.keys(bought).filter((name) => bought[name]?.rejected === undefined);
    expect([...new Set(raw)].sort()).toEqual(good.sort());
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
