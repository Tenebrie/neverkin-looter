import { HIP, paintRibbon } from '../../../client/render/three/effects/ribbonEffects.ts';
import type { SkillEffect } from '../../../client/render/three/skillEffects.ts';
import { between, createStream, easeOut, TAU } from '../../../client/render/three/stage.ts';

/** Two ribbons that wind around her while she goes on. */
export const chasseEffect: SkillEffect = {
    seconds: 0.5,
    kind: 'strike',
    create:
        ({ stage, silk: { arcs, lines, shed } }) =>
        (start, { seed }) => {
            const [hot, main] = paintRibbon(start);
            const { radius, facing } = start;
            const from = { ...start.position };
            const turn = stage.getSweep(start);
            const threads = createStream(70);
            return ({ position, progress }, seconds) => {
                const open = 0.6 + 0.4 * easeOut(progress);
                const fading = Math.max(0, (progress - 0.4) / 0.6);
                const spin = facing + turn * (easeOut(progress) * TAU * 0.9 - 1.4);
                for (const side of [0, 1]) {
                    const angle = spin + side * Math.PI;
                    arcs.add(
                        [position.x, HIP + 0.1 - side * 0.3, position.y, seed + side * 0.37],
                        [0.35, radius * 0.95 * open, angle, angle - turn * 2.3],
                        [stage.clock * 2, 0.3, 1.8 * (1 - fading), 0.2 - side * 0.3],
                        [0.18, 0.16, 0, 0],
                        hot,
                        main,
                    );
                }
                lines.add(
                    [from.x, 0.2, from.y, seed],
                    [position.x, 0.6, position.y, stage.clock],
                    [progress ** 1.4, 1, 0.18, 0.9 * (1 - progress)],
                    [0.15, turn * 0.3, 0.2, 0],
                    hot,
                    main,
                );
                for (let i = threads(seconds * (1 - fading)); i > 0; i--) {
                    const angle = spin + between(-0.5, 0.5);
                    const at = {
                        x: position.x + Math.cos(angle) * radius * 0.8,
                        y: position.y + Math.sin(angle) * radius * 0.8,
                    };
                    shed({ ...start, position: at }, 1, { speed: 3 });
                }
            };
        },
};
