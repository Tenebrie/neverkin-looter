import { rgb } from '../../../client/render/three/instances.ts';
import { getLook } from '../../../client/render/three/looks/allLooks.ts';
import type { SkillEffect } from '../../../client/render/three/skillEffects.ts';
import { between } from '../../../client/render/three/stage.ts';

/** One front hoof, as high as a nose: a small ring that faces whoever got it, and a few flecks of light. */
export const hoofboopEffect: SkillEffect = {
    seconds: 0.3,
    kind: 'strike',
    create:
        ({ stage, looks }) =>
        (effect, { seed }) => {
            const { theme, radius, position, facing } = effect;
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const at = {
                x: position.x + Math.cos(facing) * radius * 0.72,
                y: position.y + Math.sin(facing) * radius * 0.72,
            };
            stage.flash({ theme, position: at }, 26, 0.12, 5);
            stage.shake(effect, 0.12);
            const { fleck } = getLook(looks, effect.look);
            stage.burst(
                (one) => fleck(theme, one),
                9,
                { position: at, facing },
                {
                    speed: [2, 7],
                    up: [1, 4],
                    color: () => rgb(theme.main, between(0.5, 1.1)),
                    life: [0.25, 0.55],
                    size: [0.05, 0.11],
                    spread: 2.4,
                    height: 1.3,
                    drag: 3,
                    gravity: 9,
                },
            );
            return ({ progress }) => {
                const left = (1 - progress) ** 2;
                stage.glows.add(
                    [at.x, 1.3, at.y, 0.5 + progress * 0.9],
                    rgb(theme.hot, 1.4 * left),
                );
                stage.rings.add(
                    [at.x, at.y, 0.5 + progress * 0.8, 0],
                    [progress, seed, 1, 0],
                    hot,
                    main,
                );
            };
        },
};
