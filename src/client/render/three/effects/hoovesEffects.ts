import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

const DUST = 0x9c8a70;
/** Between two clouds of dust, in world units. */
const SPACING = 0.9;

/** Both hind legs at once. The ring shows what it hits: a circle that begins half its radius ahead. */
export const createKick =
    (stage: Stage): Effect =>
    (effect, { seed }) => {
        const { theme, radius, position, facing } = effect;
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const at = {
            x: position.x + (Math.cos(facing) * radius) / 2,
            y: position.y + (Math.sin(facing) * radius) / 2,
        };
        stage.flash({ theme, position: at }, 90, 0.25, 11);
        stage.shake(effect, 0.6);
        stage.wave({ position: at }, radius * 1.6);
        stage.burst('smoke', 18, effect, {
            speed: [radius * 1.5, radius * 5],
            up: [0.4, 2.2],
            color: () => rgb(DUST, between(0.25, 0.5)),
            life: [0.35, 0.9],
            size: [0.35, 0.75],
            spread: effect.arc * 0.8,
            height: 0.5,
            drag: 4,
        });
        stage.burst('shards', 22, effect, {
            speed: [6, 16],
            up: [2, 8],
            color: () => rgb(theme.main, between(0.4, 0.9)),
            life: [0.4, 0.9],
            size: [0.06, 0.15],
            spread: effect.arc * 0.6,
            height: 0.6,
            drag: 2,
            gravity: 14,
        });
        return ({ progress }) => {
            stage.rings.add([at.x, at.y, radius * 1.05, 0], [progress, seed, 2, 0], hot, main);
            const blink = Math.max(0, 1 - progress * 4);
            if (blink > 0) stage.glows.add([at.x, 1, at.y, radius], rgb(theme.hot, 1.6 * blink));
        };
    };

/** One front hoof, as high as a nose: a small ring that faces whoever got it, and a few leaves. */
export const createBoop =
    (stage: Stage): Effect =>
    (effect, { seed }) => {
        const { theme, radius, position, facing } = effect;
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const at = {
            x: position.x + Math.cos(facing) * radius * 0.72,
            y: position.y + Math.sin(facing) * radius * 0.72,
        };
        stage.flash({ theme, position: at }, 26, 0.12, 5);
        stage.shake(effect, 0.12);
        stage.burst(
            'shards',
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
            stage.glows.add([at.x, 1.3, at.y, 0.5 + progress * 0.9], rgb(theme.hot, 1.4 * left));
            stage.rings.add(
                [at.x, at.y, 0.5 + progress * 0.8, 0],
                [progress, seed, 1, 0],
                hot,
                main,
            );
        };
    };

/** Dust and leaves wherever her hooves touch the ground. */
export const createHooves =
    (stage: Stage): Effect =>
    ({ theme }) => {
        let last: { x: number; y: number } | undefined;
        return ({ position, facing }) => {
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
                color: () => rgb(theme.main, between(0.5, 1)),
                life: [0.3, 0.7],
                size: [0.05, 0.1],
                spread: 2.2,
                height: 0.2,
                drag: 2,
                gravity: 9,
            });
        };
    };
