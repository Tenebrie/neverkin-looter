import { rgb } from '../instances.ts';
import type { Effect } from '../effects.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, easeOut, TAU } from '../stage.ts';

/** Pulls everything around into the middle, along a spiral. */
export const createNova =
    (stage: Stage): Effect =>
    (effect, { seed }) => {
        const { position, radius, palette } = effect;
        const { x, y } = position;
        for (let i = 0; i < 170; i++) {
            const angle = Math.random() * TAU;
            const out = radius * between(0.75, 1.1);
            const inwards = angle + Math.PI + 0.55;
            const speed = out * between(2.6, 3.6);
            stage.particles.emit('sparks', {
                position: [x + Math.cos(angle) * out, between(0.1, 1.4), y + Math.sin(angle) * out],
                velocity: [Math.cos(inwards) * speed, between(0, 1.2), Math.sin(inwards) * speed],
                life: between(0.35, 0.65),
                size: between(0.03, 0.08),
                color: rgb(Math.random() < 0.3 ? palette.hot : palette.main, between(1.8, 4.5)),
                drag: 2.6,
                stretch: 0.05,
                delay: between(0, 0.14),
            });
        }
        stage.flash(effect, 90, 0.5, 13);
        stage.shake(effect, 0.22);
        stage.wave(effect, radius * 1.3);

        const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
        return ({ progress }) => {
            const left = 1 - progress;
            stage.rings.add([x, y, radius * 1.15, 0], [progress, seed, 1.5, 0], hot, main);
            const spin = stage.clock * 4 + seed;
            const closing = radius * (1 - easeOut(progress) * 0.8);
            stage.sigils.add([x, y, closing, spin], [2, spin, 1.2 * left, 0], hot, main);
            stage.glows.add([x, CHEST, y, 3 * left], rgb(palette.main, 1.1 * left ** 2, 1));
        };
    };
