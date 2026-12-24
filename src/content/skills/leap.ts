import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { LEAF_THEME } from '../treeSap.ts';

const SECONDS = 0.42;
const EVADE_SECONDS = 0.18;

/** A dodge for someone with four legs. Longer than a roll, and harder to steer. */
export const leap = definePlayerSkill({
    name: 'Leap',
    description: () =>
        `Leap where you are moving, or towards the cursor when standing still. Attacks miss you for the first ${EVADE_SECONDS} s.\n[[Interrupting]].`,
    icon: 'M2 19 C5 8 14 5 19 11 L21.5 8.5 L22.5 17 L14 16 L16.6 13.4 C13 9.5 7 11.5 5 19 Z',
    theme: LEAF_THEME,
    vfx: { pose: 'leap', cast: 'leap', castFollows: true, ghosts: true },
    section: 'movement',

    windup: 0,
    recovery: SECONDS,
    cooldown: 2.4,
    moveFactor: 1,
    area: { range: 0.8, arc: toRadians(360) },
    aimBy: 'movement',
    evades: EVADE_SECONDS,
    interrupts: true,
    values: { distance: 6 },
    carries: {
        by: 'dash',
        speed: (seconds, { distance }) => (distance / SECONDS) * (1.3 - (0.6 * seconds) / SECONDS),
        steering: { by: 'moving', speed: 1.5 },
    },
    execute() {},
});
