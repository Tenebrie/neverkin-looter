import type { Effect } from '../effects.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import { touchGround } from '../looks/groundLook.ts';
import type { Stage } from '../stage.ts';
import { WEIGHTS } from '../strikeWeights.ts';

/** How far behind whoever is hit its mark is, as they would hide it otherwise. */
const BEHIND = 0.45;

/** What hits looks like what it is made of, and shakes the camera a little. */
export const createImpact =
    (stage: Stage, looks: Looks, isBlow = false): Effect =>
    (effect, { share, seed }) => {
        stage.shake(effect, 0.035 * share);
        // Bright and short, as it may come several times a second.
        if (isBlow) stage.flash(effect, 26 * share, 0.12, 5);
        const { position, facing } = effect;
        const ground = touchGround(stage, looks, effect);
        const weight = (isBlow ? WEIGHTS.blow : WEIGHTS.hit) * share;
        ground.leave('hit', {
            x: position.x + Math.cos(facing) * BEHIND,
            y: position.y + Math.sin(facing) * BEHIND,
            ...{ radius: 0.7 + weight, angle: facing, weight, seed },
        });
        const drawFlare = ground.flare(position.x, position.y, 2.1, (isBlow ? 0.9 : 0.7) * share);
        const drawHit = getLook(looks, effect.look).hit(effect, { share, seed, isBlow });
        return (now, seconds) => {
            drawHit?.(now, seconds);
            drawFlare(seconds);
        };
    };
