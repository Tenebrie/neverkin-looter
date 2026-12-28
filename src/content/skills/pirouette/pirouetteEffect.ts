import { rgb } from '../../../client/render/three/instances.ts';
import { HIP, paintRibbon } from '../../../client/render/three/effects/ribbonEffects.ts';
import type { SkillEffect } from '../../../client/render/three/skillEffects.ts';
import { easeOut, TAU } from '../../../client/render/three/stage.ts';

/** How far the ribbons of her skirt reach, in metres. */
const SKIRT = 2.8;

/** The dress, opened wide by its own spin. */
export const pirouetteEffect: SkillEffect = {
    seconds: 0.6,
    kind: 'strike',
    create:
        ({ stage, silk: { arcs, shed } }) =>
        (start, { seed, share }) => {
            const [hot, main] = paintRibbon(start);
            const { theme } = start;
            // The skirt is only so long, however far a weapon reaches.
            const radius = Math.min(SKIRT, start.radius);
            stage.flash(start, 45, 0.45, 9);
            stage.wave(start, radius * 0.8);
            shed(start, 40, { speed: 8, height: 0.9 });
            return ({ position, progress }) => {
                const open = Math.sin(Math.min(1, progress * 1.15) * Math.PI) ** 0.6;
                const spin = easeOut(progress) * TAU * 2 + seed;
                for (let ribbon = 0; ribbon < 6; ribbon++) {
                    const angle = spin + (ribbon / 6) * TAU;
                    arcs.add(
                        [position.x, HIP - 0.15, position.y, seed + ribbon * 0.17],
                        [0.25, radius * open, angle, angle - 1.7],
                        [stage.clock * 2, 0.34, 1.7 * open, 0.25],
                        [0.2, 0.18, 0, 0],
                        hot,
                        main,
                    );
                }
                const ring = [progress, seed, 1.1 * share, 0] as const;
                stage.rings.add([position.x, position.y, radius * 1.1, 0], ring, hot, main);
                stage.glows.add([position.x, 1, position.y, 1.6], rgb(theme.main, 0.5 * open));
            };
        },
};
