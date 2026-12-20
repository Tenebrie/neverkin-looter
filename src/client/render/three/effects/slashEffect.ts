import type { Four } from '../instances.ts';
import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';
import { createBlades } from '../blades.ts';

/** A blade of light that swings the other way every time, with sparks along its edge. */
export function createSlash(stage: Stage): Effect {
    const blades = stage.layer(createBlades(stage.scene));
    let nextTurn = 1;

    return (effect, { seed }) => {
        const { position, facing, arc, radius, palette } = effect;
        const { x, y } = position;
        const turn = nextTurn;
        nextTurn = -turn;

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
                color: rgb(Math.random() < 0.5 ? palette.hot : palette.main, between(1.6, 4.5)),
                drag: 4,
                gravity: 8,
                stretch: 0.04,
                delay: part * 0.09,
            });
        }
        stage.flash(effect, 30, 0.2, 9);

        const [hot, main] = [rgb(palette.hot, 1.5), rgb(palette.main, 1.3)];
        return ({ progress }) => {
            const state = (brightness: number): Four => [progress, seed, brightness, turn];
            blades.add([x, 1.55, y, facing], [radius, arc * 1.15, 0.5, 1], state(2.8), hot, main);
            blades.add([x, 1.35, y, facing], [radius * 0.82, arc, -0.4, 1], state(0.8), main, main);
        };
    };
}
