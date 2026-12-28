import { HIP, paintRibbon } from '../../../client/render/three/effects/ribbonEffects.ts';
import type { SkillEffect } from '../../../client/render/three/skillEffects.ts';
import { between, createStream, easeOut } from '../../../client/render/three/stage.ts';

/** The skirt, thrown open in front of her fold by fold, and let fall again. */
export const fanDanceEffect: SkillEffect = {
    seconds: 0.55,
    kind: 'strike',
    create:
        ({ stage, silk: { arcs, shed } }) =>
        (start, { seed, share }) => {
            const [hot, main] = paintRibbon(start);
            const { facing, radius, arc } = start;
            const FOLDS = 7;
            const threads = createStream(160);
            const tilt = stage.getSweep(start);
            stage.flash(start, 34, 0.3, 9);
            return ({ position, progress }, seconds) => {
                const open = easeOut(Math.min(1, 0.2 + progress * 2.6));
                const fading = Math.max(0, (progress - 0.4) / 0.6) ** 1.3;
                for (let fold = 0; fold < FOLDS; fold++) {
                    const across = (fold / (FOLDS - 1) - 0.5) * arc * open;
                    // It opens from one side, so the last folds are still on their way.
                    const reach = radius * easeOut(Math.min(1, 0.3 + progress * 3.4 - fold * 0.05));
                    const angle = facing + tilt * across;
                    arcs.add(
                        [position.x, HIP, position.y, seed + fold * 0.13],
                        [0.3, reach, angle, angle + tilt * (0.14 + fading * 0.5)],
                        [stage.clock * 2, 0.5 * open, 0.5 * (1 - fading), 0.35 - fading * 0.8],
                        [0.06 + fading * 0.3, 0.1, 0, 0],
                        hot,
                        main,
                    );
                }
                // Its hem.
                arcs.add(
                    [position.x, HIP + 0.3 - fading * 0.6, position.y, seed + 0.7],
                    [
                        radius * open,
                        radius * open,
                        facing - (arc / 2) * open,
                        facing + (arc / 2) * open,
                    ],
                    [stage.clock * 3, 0.24, 1.5 * share * (1 - fading), 0],
                    [0.12, 0.12, 0, 0],
                    hot,
                    main,
                );
                for (let i = threads(seconds * (1 - fading)); i > 0; i--) {
                    const angle = facing + arc * between(-0.5, 0.5) * open;
                    const at = {
                        x: position.x + Math.cos(angle) * radius * open,
                        y: position.y + Math.sin(angle) * radius * open,
                    };
                    shed({ ...start, position: at }, 1, { facing: angle, spread: 0.9 });
                }
            };
        },
};
