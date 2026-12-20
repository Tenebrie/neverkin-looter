import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, TAU } from '../stage.ts';

/**
 * The floor jumps: debris and dust all around, and a wave that runs to the edge of its reach. A
 * blow to one side lands in the middle of its area instead.
 */
export const createSlam =
    (stage: Stage): Effect =>
    (blow, { seed }) => {
        const isAhead = blow.arc < TAU - 0.01;
        const out = isAhead ? blow.radius * 0.55 : 0;
        const effect = {
            ...blow,
            radius: isAhead ? blow.radius * 0.5 : blow.radius,
            position: {
                x: blow.position.x + Math.cos(blow.facing) * out,
                y: blow.position.y + Math.sin(blow.facing) * out,
            },
        };
        const { position, radius, palette } = effect;
        const { x, y } = position;
        stage.burst('shards', 34, effect, {
            speed: [3, 9],
            up: [4, 11],
            color: () => rgb(Math.random() < 0.3 ? palette.main : 0x6a6088, between(0.5, 1.2)),
            life: [0.7, 1.4],
            size: [0.08, 0.22],
            from: radius * 0.8,
            drag: 0.7,
            gravity: 26,
        });
        stage.burst('smoke', 22, effect, {
            speed: [2, 6],
            up: [0.3, 1.6],
            color: () => rgb(0x8a8098, between(0.2, 0.5)),
            life: [0.5, 1.2],
            size: [0.5, 1.1],
            from: radius * 0.9,
            drag: 3,
        });
        stage.burst('sparks', 80, effect, {
            speed: [6, 18],
            up: [1, 6],
            color: () => rgb(Math.random() < 0.4 ? palette.hot : palette.main, between(2, 5)),
            life: [0.2, 0.6],
            size: [0.04, 0.08],
            drag: 3,
            gravity: 14,
            stretch: 0.04,
        });
        stage.flash(effect, 160, 0.4, 14);
        stage.shake(effect, isAhead ? 0.3 : 0.5);
        stage.wave(effect, radius * 1.5);

        const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
        return ({ progress }) => {
            stage.rings.add([x, y, radius * 1.1, 0], [progress, seed, 2.2, 0], hot, main);
            stage.glows.add(
                [x, 0.6, y, radius * (1 - progress)],
                rgb(palette.main, (1 - progress) ** 3),
            );
        };
    };
