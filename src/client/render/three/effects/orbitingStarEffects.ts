import type { Effect } from '../effects.ts';
import { createFour, rgb, setFour, setRgb } from '../instances.ts';
import { createStarSprites } from '../looks/constellations.ts';
import { followPresence } from '../markPresence.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, easeOut, TAU } from '../stage.ts';

/** Half as wide as a star is with its halo, in metres. */
const STAR = { least: 0.4, most: 0.56 };

/** A star that circles someone: calm and round, in a haze of moonlight, and it leaves a little of itself behind now and then. */
export function createOrbitingStar(stage: Stage): Effect {
    const stars = stage.layer(createStarSprites(stage.scene, 64));
    return ({ theme }) => {
        // Now and then a warm one, as in the sky.
        const main = rgb(Math.random() < 0.3 ? theme.hot : theme.main);
        const follow = followPresence(stage, 0.9);
        const [size, phase] = [between(STAR.least, STAR.most), Math.random() * TAU];
        const dust = createStream(3.2);
        const [place, shine, color] = [createFour(), createFour(), createFour()];
        return (effect, seconds) => {
            const { shown } = follow(effect, seconds);
            const { x, y } = effect.position;
            const breath = Math.sin(stage.clock * 1.1 + phase);
            const up = (effect.height ?? 1) + 0.09 * Math.sin(stage.clock * 0.8 + phase * 2);
            stars.add(
                [x, up, y, size * (0.95 + 0.05 * breath) * (0.5 + 0.5 * shown)],
                [0, 1.3 * shown, 0, 0],
                main,
            );
            stage.glows.add(
                setFour(place, x, up, y, size * 1.5),
                setRgb(shine, theme.main, 0.2 * shown),
            );
            for (let i = shown > 0.5 ? dust(seconds) : 0; i > 0; i--)
                stage.particles.emit('stars', {
                    position: [x + between(-0.06, 0.06), up, y + between(-0.06, 0.06)],
                    velocity: [between(-0.1, 0.1), between(-0.12, 0.05), between(-0.1, 0.1)],
                    ...{ life: between(0.7, 1.2), size: between(0.09, 0.15) },
                    color: setRgb(color, Math.random() < 0.3 ? theme.hot : theme.main, 0.7),
                });
        };
    };
}

/** A small star that bursts: it opens into moonlight and pales, and a few smaller ones float out of it. */
export function createStarburst(stage: Stage): Effect {
    const stars = stage.layer(createStarSprites(stage.scene, 64));
    return (effect, { share }) => {
        const { theme, radius, position } = effect;
        const { x, y } = position;
        const main = rgb(theme.main);
        const [place, shine, color] = [createFour(), createFour(), createFour()];
        const turn = Math.random() * TAU;
        const count = Math.ceil(8 * share);
        for (let i = 0; i < count; i++) {
            const angle = turn + ((i + between(-0.3, 0.3)) / count) * TAU;
            const [far, drag] = [radius * between(0.5, 0.95), 4.5];
            stage.particles.emit('stars', {
                position: [x, 1, y],
                velocity: [
                    Math.cos(angle) * far * drag,
                    between(-0.8, 1.2),
                    Math.sin(angle) * far * drag,
                ],
                ...{ drag, gravity: -0.12, life: between(0.6, 1), size: between(0.16, 0.3) },
                color: setRgb(color, i % 3 === 0 ? theme.hot : theme.main),
            });
        }
        return ({ progress }) => {
            const open = easeOut(progress);
            const left = (1 - progress) ** 2;
            stars.add([x, 1, y, radius * (0.45 + 0.65 * open)], [0, 1.25 * left, 0, 0], main);
            stage.glows.add(
                setFour(place, x, 1, y, radius * (0.5 + 0.4 * open)),
                setRgb(shine, theme.hot, 0.55 * left * share),
            );
        };
    };
}
