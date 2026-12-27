import type { BuffDef, SelfContext } from '../../sim/api.ts';

// The parts of the Fountain Diva's song. She gives them to herself between two phrases as she
// loses health, and never goes back.

/** Below which share of her health each begins. */
export const CHORUS_BELOW = 0.65;
export const ENCORE_BELOW = 0.3;

type DivaBuff =
    'divaAwake' | 'divaSilenced' | 'divaOverture' | 'divaChorus' | 'divaSpeakersUp' | 'divaEncore';

export const divaBuffs: Record<DivaBuff, BuffDef> = {
    /** Somebody came. */
    divaAwake: { castsOnDeath: 'silence' },
    /** The lights come on and nothing hurts yet, for a phrase. */
    divaOverture: { seconds: 8 },
    /** Her loudspeakers sing along. */
    divaChorus: {},
    /** They have come up once. */
    divaSpeakersUp: {},
    /** On her loudspeakers once she is gone: they burst. */
    divaSilenced: { wear: 20_000 },
    /** She has stepped down from the fountain, and dances. */
    divaEncore: { vfx: { body: 'dancing', dims: 0.22 } },
};

type Part = 'overture' | 'verse' | 'chorus' | 'encore';

export function getPart({ stacksOf }: Pick<SelfContext, 'stacksOf'>): Part {
    if (stacksOf('divaOverture') > 0) return 'overture';
    if (stacksOf('divaEncore') > 0) return 'encore';
    return stacksOf('divaChorus') > 0 ? 'chorus' : 'verse';
}

/**
 * How long she goes on with a skill, in seconds, so that one takes a phrase of four bars with its wind-up. What it does
 * waits for the next bar.
 */
export const PHRASE = { windup: 0.3, recovery: 7.7 } as const;
