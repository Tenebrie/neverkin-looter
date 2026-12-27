import type { DamageType } from '../sim/stats.ts';
import { DAMAGE_TYPES } from '../sim/stats.ts';

/** `all` is for fans, whose shots are then of every type in turn. */
export type ShownElement = DamageType | 'all';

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
        /** What a type is shown as, of a fan with the number of its shot. */
        apply(type: DamageType, shot?: number): DamageType {
            if (shown !== 'all') return shown ?? type;
            return (shot !== undefined && DAMAGE_TYPES[shot % DAMAGE_TYPES.length]) || type;
        },
    };
};
export const shownElement = createShownElement();
