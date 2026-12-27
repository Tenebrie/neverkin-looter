import type { DamageMix, DamageType } from '../sim/stats.ts';
import { DAMAGE_TYPES } from '../sim/stats.ts';

/** `all` is for fans, whose shots are then of every type in turn. */
export type ShownElement = DamageType | 'all' | readonly [DamageType, DamageType];

/**
 * For the terminal's `element`: what everything that players do is shown as, whatever it is made of. Only the picture
 * changes.
 */
export const createShownElement = () => {
    let shown: ShownElement | undefined;
    return {
        show(type: ShownElement | undefined): void {
            shown = type;
        },
        /** The same for what is made of several. A single type is all there is. */
        applyToMix(mix: DamageMix): DamageMix {
            if (shown === undefined || shown === 'all') return mix;
            return typeof shown === 'object'
                ? { [shown[0]]: 0.5, [shown[1]]: 0.5 }
                : { [shown]: 1 };
        },
        /** What a type is shown as, of a fan with the number of its shot. */
        apply(type: DamageType, shot?: number): DamageType {
            if (typeof shown === 'object') return shown[0];
            if (shown !== 'all') return shown ?? type;
            return (shot !== undefined && DAMAGE_TYPES[shot % DAMAGE_TYPES.length]) || type;
        },
    };
};
export const shownElement = createShownElement();
