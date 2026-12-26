import { createBlades } from '../blades.ts';
import type { Four } from '../instances.ts';
import { rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, createStream } from '../stage.ts';
import type { Look } from './elementLook.ts';
import { createLightBody, getPointAlong, getTrail } from './elementLook.ts';

/** Light in the colours of a theme, for what has no look of its own. */
export function createPlainLook(stage: Stage): Look {
    const blades = stage.layer(createBlades(stage.scene));
    return {
        body: createLightBody(stage, {}),
        bright: 1,

        // In its own colour, as that says what it deals.
        coating:
            ({ theme }) =>
            ({ at, flare, shown }) => {
                const [size, bright] =
                    flare === undefined ? [0.45, 0.9] : [0.6 + 0.6 * flare, 1.5 + flare];
                stage.glows.add([...at, size], rgb(theme.main, bright * shown));
            },

        /** Light that fades, and a few sparks. */
        trail({ theme, share }) {
            const main = rgb(theme.main);
            const sparks = createStream(45 * share);
            return (flying, seconds) => {
                const trail = getTrail(flying, 1.8, 0.4);
                if (!trail) return;
                stage.lights.add(
                    [...getPointAlong(flying, trail.head), 0],
                    [...getPointAlong(flying, trail.tail), 0.07],
                    [0.8 * trail.left, 0, 0, 0],
                    main,
                    main,
                );
                for (let i = sparks(seconds); i > 0; i--)
                    stage.particles.emit('sparks', {
                        position: flying.at,
                        velocity: [between(-0.8, 0.8), between(-0.3, 0.9), between(-0.8, 0.8)],
                        life: between(0.25, 0.5),
                        size: between(0.016, 0.032),
                        color: rgb(theme.main, between(1.5, 3)),
                        drag: 2,
                        gravity: 2,
                    });
            };
        },

        edge({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot, 1.5), rgb(theme.main, 1.3)];
            return ({ x, y, height, facing, radius, arc, turn, isOnGround, progress }) => {
                const state = (brightness: number): Four => [progress, seed, brightness, turn];
                const shape = [radius, arc * 1.15, 0.5, 1] as const;
                blades.add([x, height, y, facing], shape, state(2.8), hot, main);
                if (isOnGround) return;
                const inner = [radius * 0.82, arc, -0.4, 1] as const;
                blades.add([x, height - 0.2, y, facing], inner, state(0.8), main, main);
            };
        },

        spark: (_, usual) => stage.particles.emit('sparks', usual),

        /** Sparks that fly on, and splinters with a blow. */
        hit(effect, { share, seed, isBlow }) {
            const { theme, position, facing } = effect;
            stage.burst('sparks', Math.ceil(13 * share), effect, {
                speed: [4, 14],
                up: [1, 6],
                color: () => rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(1.8, 4.5)),
                life: [0.15, 0.45],
                size: [0.03, 0.065],
                spread: 1.5,
                height: CHEST,
                drag: 3.5,
                gravity: 14,
                stretch: 0.04,
            });
            if (isBlow)
                stage.burst('shards', Math.ceil(5 * share), effect, {
                    speed: [3, 8],
                    up: [1, 5],
                    color: () => rgb(theme.main, between(0.6, 1.2)),
                    life: [0.25, 0.5],
                    size: [0.05, 0.11],
                    spread: 2,
                    height: CHEST,
                    drag: 3,
                    gravity: 12,
                });
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            // On the side that the blow came from, so that the body doesn't hide it.
            const at = {
                x: position.x - Math.cos(facing) * 0.35,
                y: position.y - Math.sin(facing) * 0.35,
            };
            return ({ position: now, progress }) => {
                const glow = rgb(theme.main, share * (1 - progress) ** 2, 1.5);
                stage.glows.add([now.x, CHEST, now.y, 0.9 + progress], glow);
                if (!isBlow) return;
                const left = Math.max(0, 1 - progress * 1.6) ** 2;
                stage.glows.add(
                    [at.x, CHEST + 0.2, at.y, 0.7 + progress * 0.8],
                    rgb(theme.hot, 1.5 * left * share),
                );
                stage.rings.add([at.x, at.y, 1, 0], [progress, seed, 1.2 * share, 0], hot, main);
            };
        },
    };
}
