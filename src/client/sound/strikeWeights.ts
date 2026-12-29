import type { AttackKind } from '../../sim/content.ts';
import type { CueName } from './cues.ts';
import { HEAVY_TONE } from './elementSounds.ts';

/** Strikes whose heavy attacks have a sound of their own. All others are only deeper then, see `HEAVY_TONE`. */
const HEAVY_CUES: Readonly<Partial<Record<CueName, CueName>>> = {
    pointSwing: 'pointSwingHeavy',
    pointHit: 'pointHitHeavy',
};

/** What a strike sounds like in this kind of attack. */
export function weighStrike(
    cue: CueName,
    attack: AttackKind | undefined,
): { cue: CueName; tone: { note: number; softer: number } } {
    const own = attack === 'heavy' ? HEAVY_CUES[cue] : cue;
    return own ? { cue: own, tone: { note: 0, softer: 0 } } : { cue, tone: HEAVY_TONE };
}
