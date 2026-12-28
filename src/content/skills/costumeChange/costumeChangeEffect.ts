import { rgb } from '../../../client/render/three/instances.ts';
import { paintRibbon } from '../../../client/render/three/effects/ribbonEffects.ts';
import type { SkillEffect } from '../../../client/render/three/skillEffects.ts';
import { between, createStream, easeOut, TAU } from '../../../client/render/three/stage.ts';

/** A new dress, wound around her from the ground up. */
export const costumeChangeEffect: SkillEffect = {
    seconds: 0.9,
    kind: 'spell',
    create:
        ({ stage, silk: { arcs } }) =>
        (start, { seed }) => {
            const [hot, main] = paintRibbon(start);
            const { radius, theme } = start;
            const motes = createStream(90);
            stage.flash(start, 30, 0.6, 9);
            return ({ position, progress }, seconds) => {
                const wound = easeOut(progress);
                const fading = Math.max(0, (progress - 0.55) / 0.45);
                for (let ribbon = 0; ribbon < 6; ribbon++) {
                    const angle = (ribbon / 6) * TAU + seed + wound * TAU * 1.1;
                    const out = radius * (1 - wound) + 0.55;
                    arcs.add(
                        [position.x, 0.1 + wound * 0.6, position.y, seed + ribbon * 0.17],
                        [out, 0.5 + out * 0.25, angle, angle + 2.6],
                        [
                            stage.clock * 1.5,
                            0.3,
                            1.5 * Math.min(1, progress * 6) * (1 - fading),
                            1.3,
                        ],
                        [0.08, 0.05, 0, 0],
                        hot,
                        main,
                    );
                }
                stage.glows.add(
                    [position.x, 1, position.y, 1.5],
                    rgb(theme.main, 0.5 * Math.sin(progress * Math.PI)),
                );
                for (let i = motes(seconds * (1 - fading)); i > 0; i--) {
                    const angle = Math.random() * TAU;
                    const out = between(0.4, 1.1);
                    stage.particles.emit('sparks', {
                        position: [
                            position.x + Math.cos(angle) * out,
                            between(0.1, 0.8),
                            position.y + Math.sin(angle) * out,
                        ],
                        velocity: [0, between(1.2, 2.8), 0],
                        life: between(0.4, 0.8),
                        size: between(0.025, 0.05),
                        color: rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1, 2.2)),
                        swirl: 1,
                    });
                }
            };
        },
};
