import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

const DUST = 0x9c8a70;
/** Between two clouds of dust, in world units. */
const SPACING = 0.9;

/** Dirt thrown up by both hind legs at once. */
export const createKick =
    (stage: Stage): Effect =>
    (effect) => {
        const { palette, radius } = effect;
        stage.flash(effect, 35, 0.18, 8);
        stage.shake(effect, 0.16);
        stage.burst('smoke', 12, effect, {
            speed: [radius * 1.5, radius * 4],
            up: [0.4, 1.8],
            color: () => rgb(DUST, between(0.25, 0.5)),
            life: [0.3, 0.7],
            size: [0.3, 0.6],
            spread: effect.arc * 0.8,
            height: 0.5,
            drag: 4,
        });
        stage.burst('shards', 12, effect, {
            speed: [5, 12],
            up: [2, 6],
            color: () => rgb(palette.main, between(0.4, 0.9)),
            life: [0.3, 0.7],
            size: [0.05, 0.12],
            spread: effect.arc * 0.6,
            height: 0.6,
            drag: 2,
            gravity: 14,
        });
        return undefined;
    };

/** Dust and leaves wherever her hooves touch the ground. */
export const createHooves =
    (stage: Stage): Effect =>
    ({ palette, facing }) => {
        let last: { x: number; y: number } | undefined;
        return ({ position }) => {
            const { x, y } = position;
            if (last && Math.hypot(x - last.x, y - last.y) < SPACING) return;
            last = { x, y };
            const behind = { position, facing: facing + Math.PI };
            stage.burst('smoke', 3, behind, {
                speed: [0.5, 2.5],
                up: [0.2, 1],
                color: () => rgb(DUST, between(0.2, 0.4)),
                life: [0.3, 0.6],
                size: [0.25, 0.5],
                spread: 1.8,
                height: 0.15,
                drag: 4,
            });
            stage.burst('shards', 3, behind, {
                speed: [1, 4],
                up: [1.5, 4],
                color: () => rgb(palette.main, between(0.5, 1)),
                life: [0.3, 0.7],
                size: [0.05, 0.1],
                spread: 2.2,
                height: 0.2,
                drag: 2,
                gravity: 9,
            });
        };
    };
