import type { DamageType } from '../../sim/stats.ts';
import type { CueName } from './cues.ts';

/** What an element sounds like, along with the weapon that it comes from. */
interface ElementSound {
    /** As it leaves the weapon. */
    cast?: CueName;
    /** As it lands on someone. */
    hit?: CueName;
    /** As it goes off. */
    burst: CueName;
}

/** The sounds of each element. What has none of its own is heard by the weapon alone. */
export const ELEMENT_SOUNDS: Readonly<Record<DamageType, ElementSound>> = {
    physical: { burst: 'poof' },
    kinetic: { burst: 'blast' },
    fire: { cast: 'fireCast', hit: 'fireHit', burst: 'blast' },
    cold: { cast: 'coldCast', hit: 'coldHit', burst: 'coldHit' },
    static: { cast: 'staticCast', hit: 'zap', burst: 'zap' },
    nature: { cast: 'natureCast', hit: 'natureHit', burst: 'natureHit' },
    force: { cast: 'forceCast', hit: 'forceHit', burst: 'forceHit' },
    spirit: { cast: 'spiritCast', burst: 'poof' },
    life: { cast: 'lifeCast', burst: 'poof' },
};

/** How much quieter a weapon is under an element that is heard, in dB. */
export const UNDER_ELEMENT = 6;
/** How much quieter the second element is than the first, in dB. */
export const SECOND_ELEMENT = 3;
