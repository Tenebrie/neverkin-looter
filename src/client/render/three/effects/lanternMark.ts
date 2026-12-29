import type { Effect } from '../effects.ts';
import { createFour, setFour, setRgb } from '../instances.ts';
import { followPresence } from '../markPresence.ts';
import type { Stage } from '../stage.ts';

/** Where a lantern hangs on a belt: ahead of the right hip, and how high, as a part of all of them. */
const HANGS = { ahead: 0.24, aside: 0.36, up: 0.53 };
/** How far towards the camera its light is drawn, up and back, so that a long coat doesn't hide it. */
const TOWARDS_CAMERA = 0.3;

/** The light in the haze around a lantern that burns brightly, in two sizes. It breathes a little, and never flickers. */
export const createLantern =
    (stage: Stage): Effect =>
    ({ theme }, { seed }) => {
        const follow = followPresence(stage, 0.8);
        const [place, shine] = [createFour(), createFour()];
        return (effect, seconds) => {
            const { position, facing, height = 1 } = effect;
            const { shown } = follow(effect, seconds);
            const [cos, sin] = [Math.cos(facing), Math.sin(facing)];
            const x = position.x + cos * HANGS.ahead - sin * HANGS.aside;
            const z = position.y + sin * HANGS.ahead + cos * HANGS.aside + TOWARDS_CAMERA;
            const breath = 1 + 0.05 * Math.sin(stage.clock * 0.9 + seed);
            const at = height * HANGS.up + TOWARDS_CAMERA;
            stage.glows.add(
                setFour(place, x, at, z, 1.5 * breath),
                setRgb(shine, theme.main, 0.24 * shown),
            );
            stage.glows.add(
                setFour(place, x, at, z, 0.36 * breath),
                setRgb(shine, theme.hot, 0.75 * shown),
            );
        };
    };
