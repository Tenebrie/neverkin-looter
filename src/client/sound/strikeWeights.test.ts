import { expect, it } from 'vitest';
import { HEAVY_TONE } from './elementSounds.ts';
import { weighStrike } from './strikeWeights.ts';

it('gives a heavy thrust its own sound as it is, and only deepens what has none', () => {
    const plain = { note: 0, softer: 0 };
    expect(weighStrike('pointHit', 'heavy')).toEqual({ cue: 'pointHitHeavy', tone: plain });
    expect(weighStrike('pointHit', 'light')).toEqual({ cue: 'pointHit', tone: plain });
    expect(weighStrike('pointSwing', undefined)).toEqual({ cue: 'pointSwing', tone: plain });
    expect(weighStrike('bladeHit', 'heavy')).toEqual({ cue: 'bladeHit', tone: HEAVY_TONE });
});
