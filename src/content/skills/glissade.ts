import { shadeTheme } from '../shadeTheme.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { SILK_THEME } from '../ribbons.ts';

const SECONDS = 0.38;
const DODGE_SECONDS = 0.18;

/** A dodge that can be taken back. */
export const glissade = definePlayerSkill({
    name: 'Glissade',
    description: () =>
        `Glide where you are moving, or towards the cursor when standing still, and leave the end of a ribbon behind. Use it again within 1.5 s to be pulled back there.\nAttacks miss you for the first ${DODGE_SECONDS} s, both ways.\n[[Interrupting]].`,
    icon: 'M15 1.5 A2.3 2.3 0 1 0 15.01 1.5 Z M12.5 7 L17 7 L22 9.5 L21 11 L16.5 9.5 L15.5 13.5 L20 21 L18 22 L12.5 14.5 L2 19 L1.5 17.5 L10.5 12 Z M1 22 C5 20 9 24 14 22 L14 23.5 C9 25 5 21.5 1 23.5 Z',
    theme: shadeTheme(SILK_THEME, { hue: -30 }),
    vfx: { pose: 'glide', cast: 'glissade', castFollows: true, ghosts: true },
    category: 'movement',

    windup: 0,
    recovery: SECONDS,
    cooldown: 2.4,
    moveFactor: 1,
    area: { range: 0.8, arc: toRadians(360) },
    aimBy: 'movement',
    dodges: DODGE_SECONDS,
    interrupts: true,
    values: { distance: 6 },
    carries: {
        by: 'dash',
        speed: (seconds, { distance }) => (distance / SECONDS) * (1.4 - (0.8 * seconds) / SECONDS),
        steering: { by: 'moving', speed: 2 },
    },
    followUp: { skill: 'glideBack', buff: 'glided', stacks: 1 },
    changeSelf: (self) => self.give('glided'),
    execute: (ctx) => ctx.tie('laid', ctx.user, { ...ctx.user.position }),
});
