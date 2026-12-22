import type { BuffDef } from '../sim/api.ts';

/** For whoever turns on the spot like a top for a few seconds, see `ActorDef.dizzyFrom`. */
export const dizzy: BuffDef = {
    name: 'Too Much Spinny',
    description: 'The world keeps going round without you. Give it a moment.',
    // A spiral.
    icon: 'M12 2 A10 10 0 1 1 2 12 L4.4 12 A7.6 7.6 0 1 0 12 4.4 Z M12 7 A5 5 0 1 0 17 12 L14.6 12 A2.6 2.6 0 1 1 12 9.4 Z',
    theme: { hot: 0xfff0ff, main: 0xff9ae0, deep: 0x7a1f6a },
    vfx: { mark: 'stars' },
    seconds: 2,
    stuns: true,
};
