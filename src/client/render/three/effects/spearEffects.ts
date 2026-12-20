import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between, createStream } from '../stage.ts';

const HEIGHT = 1.75;
const LENGTH = 2.4;

/** `thick` is that of the spear, and `shake` how much the camera feels it. */
interface ThrustStyle {
    sparks: number;
    thick: number;
    shake: number;
}
export const jab: ThrustStyle = { sparks: 6, thick: 0.12, shake: 0 };
export const lunge: ThrustStyle = { sparks: 18, thick: 0.24, shake: 0.2 };

/** Her spear, reaching further than it should. It moves along with her. */
export const createThrust =
    (stage: Stage, { sparks, thick, shake }: ThrustStyle): Effect =>
    (effect) => {
        const { position, facing, radius, palette } = effect;
        const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        const end = { x: position.x + x * radius * 0.85, y: position.y + z * radius * 0.85 };
        if (shake > 0) {
            stage.shake(effect, shake);
            stage.flash({ palette, position: end }, 30, 0.2, 8);
        }
        stage.burst(
            'sparks',
            sparks,
            { position: end, facing },
            {
                speed: [3, 9],
                up: [-0.5, 2],
                color: () => rgb(palette.main, between(1.2, 3)),
                life: [0.12, 0.3],
                size: [0.025, 0.05],
                spread: 0.7,
                height: HEIGHT,
                drag: 5,
                stretch: 0.04,
            },
        );
        return ({ position: at, progress }) => {
            // It has already hit, so it starts far out.
            const out = progress < 0.15 ? 0.6 + (progress / 0.15) * 0.4 : 1;
            const fading = Math.max(0, (progress - 0.35) / 0.65);
            const tip = radius * (0.55 + 0.45 * out * (1 - fading * 0.6));
            const middle = tip - LENGTH / 2;
            stage.spears.add(
                [at.x + x * middle, HEIGHT, at.y + z * middle, LENGTH],
                [facing, 0, thick * (1 - fading), 1.3],
                hot,
                main,
            );
            const glow = rgb(palette.main, (1 - fading) * thick * 5);
            stage.glows.add([at.x + x * tip, HEIGHT, at.y + z * tip, 0.5], glow);
        };
    };

/** A spear that flies straight through everyone, shedding leaves. */
export const createSpearThrow =
    (stage: Stage): Effect =>
    ({ position, facing, radius, palette }) => {
        const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        const leaves = createStream(130);
        return ({ progress }, seconds) => {
            const flown = Math.min(1, progress / 0.6);
            const fading = Math.max(0, (progress - 0.6) / 0.4);
            const middle = 0.8 + (radius - 1.6) * flown;
            const at = [position.x + x * middle, HEIGHT, position.y + z * middle] as const;
            stage.spears.add([...at, LENGTH], [facing, 0, 0.2 * (1 - fading), 1.5], hot, main);
            stage.glows.add([...at, 1], rgb(palette.main, 0.8 * (1 - fading)));
            if (flown >= 1) return;
            for (let i = leaves(seconds); i > 0; i--) {
                stage.particles.emit('shards', {
                    position: [at[0], HEIGHT + between(-0.2, 0.2), at[2]],
                    velocity: [between(-1.5, 1.5), between(-0.5, 1.5), between(-1.5, 1.5)],
                    life: between(0.3, 0.7),
                    size: between(0.05, 0.1),
                    color: rgb(palette.main, between(0.5, 1.1)),
                    drag: 2,
                    gravity: 4,
                });
            }
        };
    };
