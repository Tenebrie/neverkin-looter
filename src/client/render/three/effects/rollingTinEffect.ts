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
/** How high one goes that is tossed, for each metre of its way. */
const ARC = 0.32;

/**
 * A tin that drops out of something, bounces once and rolls to where it comes to lie. One that has nowhere to go stands there
 * and trembles, harder and harder, with fizz coming out of it.
 */
export function createRollingTin(stage: Stage, isTossed: boolean): Effect {
    // Around its middle, as that is what it rolls around.
    const shape = createTinShape(SIZE).translate(0, -SIZE / 2, 0);
    const tins = stage.layer(createTumblingThings(stage.scene, shape, 16));

    return ({ theme }) => {
        const lean = between(-0.25, 0.25);
        const white = rgb(0xffffff, 1.1);
        let owed = 0;
        return ({ position, origin = position, progress }, seconds) => {
            const [x, z] = [position.x - origin.x, position.y - origin.y];
            if (Math.hypot(x, z) < 0.05) {
                const hard = progress ** 1.5;
                const [by, tip] = [between(-0.05, 0.05) * hard, between(-0.3, 0.3) * hard];
                const hop = Math.abs(Math.sin(progress ** 2 * 40)) * 0.09 * hard;
                const swollen = 1 + 0.22 * hard;
                const at = [position.x + by, SIZE * 0.5 * swollen + hop, position.y] as const;
                tins.add([...at, swollen], [tip, lean, tip * 0.6, 0], white);
                stage.glows.add([...at, 0.8 + hard], rgb(theme.main, 0.5 + 1.6 * hard));
                owed += seconds * (12 + 70 * hard);
                for (; owed >= 1; owed--)
                    stage.particles.emit('sparks', {
                        position: [at[0], at[1] + SIZE * 0.5, at[2]],
                        velocity: [between(-0.9, 0.9), between(1.2, 3.4), between(-0.9, 0.9)],
                        life: between(0.25, 0.5),
                        size: between(0.025, 0.055),
                        color: rgb(theme.hot, between(0.7, 1.6)),
                        gravity: 8,
                        stretch: 0.04,
                        drag: 1,
                    });
                return;
            }
            const gone = isTossed ? progress : 1 - (1 - progress) ** 2;
            const [at, on] = [origin.x + x * gone, origin.y + z * gone];
            const falling = Math.max(0, 1 - progress / FALLS_FOR);
            const bounce = Math.abs(Math.sin(progress * Math.PI * 3)) * 0.14 * (1 - progress);
            const lies = SIZE * 0.38;
            const arc = Math.hypot(x, z) * ARC * 4 * progress * (1 - progress);
            const height = lies + (SLOT - lies) * falling ** 2 + (isTossed ? arc : bounce);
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
