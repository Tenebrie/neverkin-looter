import type { EntityDef } from '../../sim/api.ts';

const theme = { hot: 0xf4ffe6, main: 0xb8f08a, deep: 0x2f5a2a };

/** What a drink gives back, as a share of all the health that someone can have. */
const HEALS = 0.25;
/** Only those who have lost this much of theirs are thirsty. */
const THIRSTY_BELOW = 0.9;

/**
 * A drink, for whoever gets to it first. Machines don't drink what they sell, and those with a name are above
 * picking things up from the floor.
 */
export const tin: EntityDef = {
    model: { name: 'tin', color: theme.main },
    vfx: { use: { style: 'nova', theme, radius: 1.3 } },
    sound: 'tin',
    reach: 0.35,
    treat: {
        seconds: 9,
        draws: ({ kind, healthLeft, isTitled }) =>
            healthLeft < THIRSTY_BELOW && !isTitled && kind !== 'vendling',
        take: (ctx) => ctx.heal(HEALS),
    },
};
