import type { AttackKind } from '../../sim/content.ts';
import type { DamageType } from '../../sim/stats.ts';
import { tunable } from '../tuning.ts';
import type { CueName } from './cues.ts';
import type { StrikeMaterial } from '../../sim/strikes.ts';

/** One sound for both kinds of attack, which is deeper for heavy ones, see `HEAVY_TONE`, or one for each. */
type ByAttack = CueName | Readonly<Record<AttackKind, CueName>>;

/** What an element sounds like, along with the weapon that it comes from. */
interface ElementSound {
    /** As it is swung or cast. */
    cast?: ByAttack;
    /** As it is shot, if that is another. */
    shot?: ByAttack;
    /** As it lands on someone. */
    hit?: ByAttack;
    /** As what it built up strikes by itself, if that is another than a hit. */
    strike?: CueName;
    /** As it goes off. */
    burst: CueName;
    /** Weapons that sound like it by themselves, so that it isn't heard along with their shots and hits. */
    soundsLike?: StrikeMaterial;
}

/** The sounds of each element. What has none of its own is heard by the weapon alone. */
export const ELEMENT_SOUNDS: Readonly<Record<DamageType, ElementSound>> = {
    physical: { burst: 'poof' },
    kinetic: {
        cast: { light: 'kineticCast', heavy: 'kineticCastHeavy' },
        hit: { light: 'kineticHit', heavy: 'kineticHitHeavy' },
        burst: 'blast',
        soundsLike: 'shot',
    },
    fire: {
        cast: { light: 'fireCast', heavy: 'fireCastHeavy' },
        hit: { light: 'fireHit', heavy: 'fireHitHeavy' },
        burst: 'blast',
    },
    cold: {
        cast: { light: 'coldCast', heavy: 'coldCastHeavy' },
        hit: { light: 'coldHit', heavy: 'coldHitHeavy' },
        burst: 'coldHit',
    },
    static: {
        cast: 'staticCast',
        shot: { light: 'staticShot', heavy: 'staticShotHeavy' },
        hit: { light: 'zap', heavy: 'zapHeavy' },
        strike: 'staticStrike',
        burst: 'zap',
    },
    nature: {
        cast: { light: 'natureCast', heavy: 'natureCastHeavy' },
        hit: { light: 'natureHit', heavy: 'natureHitHeavy' },
        burst: 'natureHitHeavy',
    },
    force: {
        cast: { light: 'forceCast', heavy: 'forceCastHeavy' },
        hit: { light: 'forceHit', heavy: 'forceHitHeavy' },
        burst: 'forceHit',
    },
    spirit: {
        cast: { light: 'spiritCast', heavy: 'spiritCastHeavy' },
        hit: { light: 'spiritHit', heavy: 'spiritHitHeavy' },
        burst: 'poof',
    },
    astral: {
        cast: { light: 'astralCast', heavy: 'astralCastHeavy' },
        hit: { light: 'astralHit', heavy: 'astralHitHeavy' },
        burst: 'astralHit',
    },
    life: {
        cast: { light: 'lifeCast', heavy: 'lifeCastHeavy' },
        hit: { light: 'lifeHit', heavy: 'lifeHitHeavy' },
        burst: 'poof',
    },
};

/** How a sound differs with a heavy attack that has none of its own for that: deeper, in semitones, and louder, in dB. */
export const HEAVY_TONE = { note: -4, softer: -2 } as const;

/** Takes the edge off what is heard at every attack. */
const elementHighs = tunable('sound.elementHighs', -4, {
    least: -24,
    most: 12,
    help: 'How much louder the highs of an element are, in dB. Less than 0 is less sharp',
});

/** What an element sounds like at that moment of an attack, if it has a sound for it. */
export function getElementSound(
    type: DamageType,
    moment: 'cast' | 'shot' | 'hit' | 'strike',
    attack: AttackKind = 'light',
    material?: StrikeMaterial,
): { cue: CueName; tone: { note?: number; softer?: number; highs: number } } | undefined {
    const { cast, shot = cast, hit, strike = hit, soundsLike } = ELEMENT_SOUNDS[type];
    const sound = { cast, shot, hit, strike }[moment];
    const highs = elementHighs.value;
    if (sound === undefined) return undefined;
    if (soundsLike !== undefined && soundsLike === material) return undefined;
    if (typeof sound !== 'string') return { cue: sound[attack], tone: { highs } };
    return { cue: sound, tone: { highs, ...(attack === 'heavy' && HEAVY_TONE) } };
}

/** How much quieter the swing or shot of a weapon is under an element that is heard, in dB. */
export const underElement = tunable('sound.underElement', 10, {
    least: 0,
    most: 40,
    help: 'How much quieter a weapon swings or fires when an element is heard with it, in dB',
});
/** The same for its hit, in dB. */
export const hitUnderElement = tunable('sound.hitUnderElement', 5, {
    least: 0,
    most: 40,
    help: 'How much quieter a weapon hits when an element is heard with it, in dB',
});
/** How much quieter the second element is than the first, in dB. */
export const SECOND_ELEMENT = 3;
