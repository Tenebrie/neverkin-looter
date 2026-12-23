import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { CueDef } from './cues.ts';
import { CUE_NAMES, CUES, getSoundName } from './cues.ts';

const bought = JSON.parse(
    readFileSync(new URL('../../../docs/boughtSounds.json', import.meta.url), 'utf8'),
) as Record<string, { rejected?: string }>;

it('uses every sound that was bought and not rejected, and no other', () => {
    const used = CUE_NAMES.flatMap((cue) =>
        CUES[cue].candidates.map((candidate) => getSoundName(cue, candidate)),
    );
    const good = Object.keys(bought).filter((name) => bought[name]?.rejected === undefined);
    expect(used.sort()).toEqual(good.sort());
});

it('has no layers within layers, which would not be heard', () => {
    const cues: Readonly<Record<string, CueDef>> = CUES;
    for (const cue of CUE_NAMES)
        for (const layer of cues[cue]?.layers ?? [])
            expect(cues[layer.cue]?.layers).toBeUndefined();
});

it('knows its cues by name when it compiles', () => {
    // @ts-expect-error There is no such cue.
    expect(CUES.hitt).toBeUndefined();
});
