import type { Content } from '../../src/sim/content.ts';
import { DAMAGE_TYPES, isHealingType } from '../../src/sim/stats.ts';

type Types = NonNullable<Content['damageTypes']>;

/**
 * Every type of damage with nothing but its name, such as `Fire`, for content of tests, which has to have them all. So a new
 * type needs no test to change. What `own` has replaces that.
 */
export const createPlainTypes = (own: Partial<Types> = {}): Types =>
    ({
        ...Object.fromEntries(
            DAMAGE_TYPES.map((type) => [
                type,
                {
                    name: type.charAt(0).toUpperCase() + type.slice(1),
                    theme: { hot: 0, main: 0, deep: 0 },
                    ...(isHealingType(type) && { heals: 0 }),
                },
            ]),
        ),
        ...own,
    }) as Types;
