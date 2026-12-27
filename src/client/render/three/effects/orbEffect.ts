import { rgb } from '../instances.ts';
import type { FlyingEffect } from '../effects.ts';
import { getBodyLeft, getBurst, getEmission } from '../flightEnds.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import type { Flying } from '../looks/elementLook.ts';
import type { Stage } from '../stage.ts';

/** How high it flies above the straight line to its landing. */
const ARC = { base: 1.2, perUnit: 0.22 };
const HAND = 0.75;
const GROUND = 0.15;

/** A ball of light that flies in a high curve, and leaves behind what it is made of. */
export const createOrb =
    (stage: Stage, looks: Looks): FlyingEffect =>
    (effect, { seed, share }) => {
        const { theme } = effect;
        const drawTrail = getLook(looks, effect.look).trail({
            ...{ theme, seed, share },
            ...{ range: 1e4, edge: Infinity },
        });
        let last: Flying['at'] | undefined;
        let flown = 0;

        return ({ part, ended }, { position, origin = position }, seconds) => {
            const [x, z] = [position.x - origin.x, position.y - origin.y];
            const distance = Math.hypot(x, z);
            const top = ARC.base + distance * ARC.perUnit;
            const at = [
                origin.x + x * part,
                HAND * (1 - part) + GROUND * part + top * 4 * part * (1 - part),
                origin.y + z * part,
            ] as const;
            const from = last ?? at;
            flown += Math.hypot(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
            last = at;
            const climb = GROUND - HAND + top * 4 * (1 - 2 * part);
            const shown = getBodyLeft(ended);
            drawTrail(
                {
                    ...{ at, flown, shown, length: 0.4, thick: 0.2 },
                    ...{ yaw: Math.atan2(z, x), pitch: Math.atan2(climb, distance) },
                    isLaying: getEmission(ended) > 0,
                },
                seconds,
            );
            const burst = getBurst(ended);
            if (shown <= 0 && burst <= 0) return;
            // It breathes, slowly.
            const size = 1 + Math.sin(stage.clock * 9 + seed) * 0.06;
            stage.glows.add([...at, 0.95 * size], rgb(theme.main, 1.3 * shown, shown));
            stage.glows.add([...at, 0.36 * size], rgb(theme.hot, 4.5 * shown));
            if (burst > 0) stage.glows.add([...at, 1.7 - 0.7 * burst], rgb(theme.main, burst));
            if (!ended) stage.flash({ theme, position: { x: at[0], y: at[2] } }, 25, 0, 9, at[1]);
        };
    };
