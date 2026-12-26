import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';
import { createTinShape } from '../tinShape.ts';
import { createTumblingThings } from '../tumblingThings.ts';

const SIZE = 0.52;
/** Where it comes out, above the ground, and the part of its way after which it is down. */
const SLOT = 0.4;
const FALLS_FOR = 0.3;

/** A tin that drops out of something, bounces once and rolls to where it comes to lie. */
export function createRollingTin(stage: Stage): Effect {
    // Around its middle, as that is what it rolls around.
    const shape = createTinShape(SIZE).translate(0, -SIZE / 2, 0);
    const tins = stage.layer(createTumblingThings(stage.scene, shape, 16));

    return ({ theme }) => {
        const lean = between(-0.25, 0.25);
        const white = rgb(0xffffff, 1.1);
        return ({ position, origin = position, progress }) => {
            const [x, z] = [position.x - origin.x, position.y - origin.y];
            const gone = 1 - (1 - progress) ** 2;
            const [at, on] = [origin.x + x * gone, origin.y + z * gone];
            const falling = Math.max(0, 1 - progress / FALLS_FOR);
            const bounce = Math.abs(Math.sin(progress * Math.PI * 3)) * 0.14 * (1 - progress);
            const lies = SIZE * 0.38;
            const height = lies + (SLOT - lies) * falling ** 2 + bounce;
            const rolled = (Math.hypot(x, z) * gone) / lies;
            // On its side, across its way, and at the end up onto its foot.
            const standing = Math.max(0, (progress - 0.85) / 0.15);
            tins.add(
                [at, height + standing * 0.18, on, 1],
                [
                    (Math.PI / 2) * (1 - standing),
                    Math.atan2(-z, x) + lean * (1 - progress),
                    -rolled * (1 - standing),
                    0,
                ],
                white,
            );
            stage.glows.add([at, 0.2, on, 0.7], rgb(theme.main, 0.5));
        };
    };
}
