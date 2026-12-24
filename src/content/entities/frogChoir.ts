import type { EntityDef } from '../../sim/api.ts';

const pond = { hot: 0xf4ffe0, main: 0x9be07a, deep: 0x1f7a4a };

/** Sings its note, in semitones above the lowest one, when somebody walks past. */
const defineFrog = (note: number, color: number): EntityDef => ({
    model: { name: 'frog', note, color },
    vfx: { use: { style: 'nova', theme: pond, radius: 0.5 } },
    solid: 0.25,
    // Most of the raft, as `STAGE` in `frogModel.ts`.
    reach: 2.9,
    touch: 'noticed',
});

/**
 * Eight frogs who rehearse on a raft behind the market. They only know the notes of a pentatonic scale, so
 * whoever runs past them, in whichever order, gets a tune out of them.
 */
export const frogChoir = {
    frogBass: defineFrog(0, 0x4f7a4e),
    frogBaritone: defineFrog(2, 0x5f8a48),
    frogTenor: defineFrog(4, 0x4b8a72),
    frogCountertenor: defineFrog(7, 0x7a9a48),
    frogAlto: defineFrog(9, 0x9a9a44),
    frogMezzo: defineFrog(12, 0x5a9a8c),
    frogSoprano: defineFrog(14, 0xa8a850),
    frogTreble: defineFrog(16, 0xc08a58),
} satisfies Record<string, EntityDef>;
