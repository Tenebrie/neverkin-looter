import type { EntityDef, GroundRect } from '../../sim/api.ts';
import { listFrogParts } from '../frogTunes.ts';

const pond = { hot: 0xf4ffe0, main: 0x9be07a, deep: 0x1f7a4a };

/** Right below a frog, on the chalked note in front of it, however far down the raft. Between two is a gap. */
const BELOW: GroundRect = { at: { x: 0, y: 2.1 }, width: 0.5, depth: 4.2 };
/** Across the bridge to the raft, from where the bass sits. */
const BRIDGE: GroundRect = { at: { x: -1.6, y: -1.9 }, width: 3, depth: 1 };

/** Sings when somebody walks past, what the tune of the day has for its seat, see `frogTunes.ts`. */
const defineFrog = (
    seat: number,
    voice: number,
    color: number,
    hears: readonly GroundRect[] = [BELOW],
): EntityDef => ({
    model: { name: 'frog', voice, parts: listFrogParts(seat), hears, color },
    vfx: { use: { style: 'nova', theme: pond, radius: 0.5 } },
    solid: 0.25,
    touch: { noticesIn: hears },
});

/**
 * Eight frogs who rehearse on a raft behind the market, from west to east. The bass can't wait, and greets
 * everyone who comes over the bridge.
 */
export const frogChoir = {
    frogBass: defineFrog(0, 0, 0x4f7a4e, [BELOW, BRIDGE]),
    frogBaritone: defineFrog(1, 2, 0x5f8a48),
    frogTenor: defineFrog(2, 4, 0x4b8a72),
    frogCountertenor: defineFrog(3, 7, 0x7a9a48),
    frogAlto: defineFrog(4, 9, 0x9a9a44),
    frogMezzo: defineFrog(5, 12, 0x5a9a8c),
    frogSoprano: defineFrog(6, 14, 0xa8a850),
    frogTreble: defineFrog(7, 16, 0xc08a58),
} satisfies Record<string, EntityDef>;
