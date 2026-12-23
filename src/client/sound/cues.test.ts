import { expect, it } from 'vitest';
import type { CueDef } from './cues.ts';
import { CUE_NAMES, CUES } from './cues.ts';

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
