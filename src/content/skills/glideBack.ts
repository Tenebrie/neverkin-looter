import { shadeTheme } from '../shadeTheme.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { SILK_THEME } from '../ribbons.ts';
import { glissade } from './glissade.ts';

const DODGE_SECONDS = 0.18;
const BACK_SECONDS = 0.24;

/** Home again, as if nothing had happened. */
export const glideBack = definePlayerSkill({
    name: 'Glissade',
    description: () => 'Be pulled back to the end of the ribbon that you left behind',
    icon: glissade.icon,
    theme: shadeTheme(SILK_THEME, { hue: -30 }),
    vfx: { pose: 'glide', cast: 'glissade', castFollows: true, ghosts: true },

    windup: 0,
    recovery: BACK_SECONDS,
    moveFactor: 1,
    area: { range: 0.8, arc: toRadians(360) },
    dodges: DODGE_SECONDS,
    interrupts: true,
    followsAim: false,
    carries: { by: 'return', to: 'glided' },
    changeSelf: (self) => self.take('glided'),
    execute() {},
});
