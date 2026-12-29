import type { AttackKind } from '../../sim/content.ts';
import type { DamageType } from '../../sim/stats.ts';
import { tunable } from '../tuning.ts';
import type { CueName } from './cues.ts';

/** One sound for both kinds of attack, which is deeper for heavy ones, see `HEAVY_TONE`, or one for each. */
type ByAttack = CueName | Readonly<Record<AttackKind, CueName>>;

/** What an element sounds like, along with the weapon that it comes from. */
interface ElementSound {
    /** As it leaves the weapon. */
    cast?: ByAttack;
    /** As it lands on someone. */
    hit?: ByAttack;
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
    nature: {
        cast: { light: 'natureCast', heavy: 'natureCastHeavy' },
        hit: { light: 'natureHit', heavy: 'natureHitHeavy' },
        burst: 'natureHitHeavy',
    },
    force: { cast: 'forceCast', hit: 'forceHit', burst: 'forceHit' },
    spirit: { cast: 'spiritCast', burst: 'poof' },
    life: { cast: 'lifeCast', burst: 'poof' },
};

/** How a sound differs with a heavy attack that has none of its own for that: deeper, in semitones, and louder, in dB. */
export const HEAVY_TONE = { note: -4, softer: -2 } as const;

/** What an element sounds like at that moment of an attack, if it has a sound for it. */
export function getElementSound(
    type: DamageType,
    moment: 'cast' | 'hit',
    attack: AttackKind = 'light',
): { cue: CueName; tone: { note?: number; softer?: number } } | undefined {
    const sound = ELEMENT_SOUNDS[type][moment];
    if (sound === undefined) return undefined;
    if (typeof sound !== 'string') return { cue: sound[attack], tone: {} };
    return { cue: sound, tone: attack === 'heavy' ? HEAVY_TONE : {} };
}

/** How much quieter the swing or shot of a weapon is under an element that is heard, in dB. */
export const underElement = tunable('sound.underElement', 10, {
    least: 0,
    most: 40,
    help: 'How much quieter a weapon swings or fires when an element is heard with it, in dB',
});
/** How much quieter the second element is than the first, in dB. */
export const SECOND_ELEMENT = 3;
