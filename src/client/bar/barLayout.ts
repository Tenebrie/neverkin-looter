import type { SkillSlot } from '../../sim/world.ts';

// Where everything on the bar is, in CSS pixels from its top left. The shaders of the mist and the
// buttons know its width and that of the mist.

export const BAR = { width: 858, height: 196 };
/** An orb, with the shadow and light around it, at either end. */
export const ORB_SIZE = 196;
/** Along the bottom of the bar, and as wide. */
export const MIST_HEIGHT = 150;

export interface ButtonPlace {
    slot: SkillSlot;
    /** The middle of it. */
    x: number;
    y: number;
    size: number;
    /** Not there at all for a class without a skill in it. */
    isExtra?: boolean;
    /** How brightly the mist around it lights up when it is used. */
    light: number;
}

const SMALL = { y: 132, size: 52 };
/** In a row above the others. */
const EXTRA = { y: 78, size: 42, light: 0.8, isExtra: true } as const;

/**
 * From left to right: attacks, the ultimate in the middle, and what helps yourself. Basic attacks are
 * used all the time, so they hardly light up, and the ultimate moves the mist instead.
 */
export const BUTTONS: readonly ButtonPlace[] = [
    { slot: 0, x: 232, ...SMALL, light: 0.35 },
    { slot: 'secondary', x: 292, ...SMALL, light: 0.8 },
    { slot: 1, x: 352, ...SMALL, light: 1 },
    { slot: 3, x: 429, y: 123, size: 66, light: 0 },
    { slot: 2, x: 506, ...SMALL, light: 0.8 },
    { slot: 'dodge', x: 566, ...SMALL, light: 0.7 },
    { slot: 4, x: 626, ...SMALL, light: 1 },
    { slot: 5, x: 506, ...EXTRA },
    { slot: 6, x: 566, ...EXTRA },
    { slot: 7, x: 626, ...EXTRA },
];
export const BUTTON_COUNT = BUTTONS.length;
/** Round, and larger than the others. */
export const ULTIMATE = 3;
/** Its index among the buttons. */
export const BIG_BUTTON = BUTTONS.findIndex(({ slot }) => slot === ULTIMATE);
