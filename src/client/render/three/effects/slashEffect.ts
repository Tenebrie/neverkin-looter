import type { Four } from '../instances.ts';
import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';
import { createBlades } from '../blades.ts';
import { createSweptGround } from '../groundMarks.ts';

/**
 * A blade of light that swings the way its user does, with sparks along its edge. One with an `edge` also lights up
 * all of the ground that it hits, however large that is, and most where it is strongest.
 */
export function createSlash(stage: Stage): Effect {
    const blades = stage.layer(createBlades(stage.scene));
    const ground = stage.layer(createSweptGround(stage.scene));

    return (effect, { seed }) => {
        const { position, facing, arc, radius, theme, edge } = effect;
        const { x, y } = position;
        const turn = stage.getSweep(effect);

        for (let i = 0; i < 34; i++) {
            // Follow the blade's edge as it passes.
            const part = Math.random();
            const angle = facing + (part - 0.5) * arc * turn;
            const at = radius * between(0.75, 1);
            const onwards = angle + (Math.PI / 2) * turn;
            const speed = between(3, 11);
            stage.particles.emit('sparks', {
                position: [x + Math.cos(angle) * at, between(0.6, 1.2), y + Math.sin(angle) * at],
                velocity: [
                    Math.cos(onwards) * speed + Math.cos(angle) * 3,
                    between(0, 4),
                    Math.sin(onwards) * speed + Math.sin(angle) * 3,
                ],
                life: between(0.15, 0.5),
                size: between(0.025, 0.06),
                color: rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(1.6, 4.5)),
                drag: 4,
                gravity: 8,
                stretch: 0.04,
                delay: part * 0.09,
            });
        }
        stage.flash(effect, 30, 0.2, 9);

        const [hot, main] = [rgb(theme.hot, 1.5), rgb(theme.main, 1.3)];
        return ({ progress }) => {
            const state = (brightness: number): Four => [progress, seed, brightness, turn];
            // Close to the ground if that is lit too, so that both end in the same place on screen.
            const height = edge === undefined ? 1.55 : 0.6;
            blades.add([x, height, y, facing], [radius, arc * 1.15, 0.5, 1], state(2.8), hot, main);
            if (edge !== undefined) {
                ground.add([x, y, radius, facing], [arc, edge, turn, 0], state(0.9), hot, main);
                return;
            }
            blades.add([x, 1.35, y, facing], [radius * 0.82, arc, -0.4, 1], state(0.8), main, main);
        };
    };
}
