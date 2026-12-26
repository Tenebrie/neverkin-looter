import type { Effect } from '../effects.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import type { Stage } from '../stage.ts';

/** What hits looks like what it is made of, and shakes the camera a little. */
export const createImpact =
    (stage: Stage, looks: Looks, isBlow = false): Effect =>
    (effect, { share, seed }) => {
        stage.shake(effect, 0.035 * share);
        // Bright and short, as it may come several times a second.
        if (isBlow) stage.flash(effect, 26 * share, 0.12, 5);
        return getLook(looks, effect.look).hit(effect, { share, seed, isBlow });
    };
