import type { FlyingEffect } from '../effects.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';
import { findMuzzle, flyShot } from './shotEffect.ts';

/** How large a pellet is next to a shot by itself, and how far above or below its way it may end, and ahead or behind it may fly, in metres. */
const PELLET = { size: 0.5, strays: 0.17, leads: 0.35 };

/** One pellet of many that are fired at once: a small shot. What all of them leave the muzzle with is `muzzleEffect.ts`. */
export const createPellets =
    (stage: Stage, looks: Looks): FlyingEffect =>
    (effect, start) =>
        flyShot(stage, looks, effect, start, {
            look: getLook(looks, effect.look),
            muzzle: findMuzzle(stage, effect),
            size: PELLET.size,
            rises: between(-PELLET.strays, PELLET.strays),
            leads: between(-PELLET.leads, PELLET.leads),
        });
