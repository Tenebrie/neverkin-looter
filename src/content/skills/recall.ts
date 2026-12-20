import { toRadians, definePlayerSkill } from '../defineSkill.ts';

/** Takes a player back to town. */
export const recall = definePlayerSkill({
    name: 'Return to Town',
    description: () =>
        'Leave the rift. Moving or being hit interrupts it. The portal leads back to the same spot.',
    icon: 'M12 3 L21 11 L18 11 L18 20 L14 20 L14 14 L10 14 L10 20 L6 20 L6 11 L3 11 Z',
    look: {
        palette: { hot: 0xe8fbff, main: 0x58b4ff, deep: 0x2038c0 },
        windup: 'area',
        charge: 'charge',
    },

    windup: 1.8,
    recovery: 0.3,
    moveFactor: 1,
    area: { range: 1.4, arc: toRadians(360) },
    interruptible: true,
    execute: (ctx) => ctx.goHome(),
});
