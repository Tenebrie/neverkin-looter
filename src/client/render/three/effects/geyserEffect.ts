import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, TAU } from '../stage.ts';

/** How high the water gets, in metres, and how fast it has to leave the ground for that. */
const HEIGHT = 5;
const GRAVITY = 13;
const FASTEST = Math.sqrt(2 * GRAVITY * HEIGHT);
/** For how long it shoots, in seconds. */
const LASTS = 0.4;
/** Drops a second, for a single one. */
const FLOW = 420;

/** Water that shoots up out of the ground, lit from below, and rains down again. Many go off at once, so each is light. */
export const createGeyser =
    (stage: Stage): Effect =>
    (effect, { share }) => {
        const { position, radius, theme } = effect;
        const { x, y } = position;
        const light = Math.max(0.5, share);
        stage.flash(effect, 60 * share, 0.45, 9, 1.2);
        stage.shake(effect, 0.16 * share);
        stage.burst('wisps', Math.ceil(16 * light), effect, {
            speed: [radius * 1.2, radius * 2.6],
            up: [0.3, 1.6],
            color: () => rgb(theme.main, between(0.25, 0.6), 0.5),
            life: [0.4, 0.8],
            size: [0.25, 0.5],
            height: 0.15,
            drag: 3.5,
        });
        let age = 0;
        let owed = 0;
        return (_, seconds) => {
            age += seconds;
            const push = Math.max(0, 1 - age / LASTS);
            if (push > 0) {
                owed += FLOW * light * seconds;
                for (; owed >= 1; owed--) {
                    const angle = Math.random() * TAU;
                    const out = radius * 0.45 * Math.sqrt(Math.random());
                    const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
                    // Those in the middle go the highest.
                    const fast = FASTEST * (1.02 - (out / radius) * 0.9) * between(0.75, 1);
                    stage.particles.emit('sparks', {
                        position: [x + dx * out, 0.05, y + dz * out],
                        velocity: [dx * between(0.2, 1.5), fast, dz * between(0.2, 1.5)],
                        life: between(0.8, 1.35),
                        size: between(0.05, 0.11),
                        color: rgb(
                            Math.random() < 0.35 ? theme.hot : theme.main,
                            between(1.2, 2.8),
                        ),
                        gravity: GRAVITY,
                        stretch: 0.045,
                        drag: 0.15,
                    });
                }
            }
            // The light in the water, which rises with it and sinks back.
            const swell = Math.exp(-age * 3.6) * Math.min(1, age * 14);
            if (swell < 0.01) return;
            for (const [part, size] of [
                [0.06, 1.1],
                [0.3, 0.8],
                [0.58, 0.55],
            ] as const) {
                const height = 0.2 + HEIGHT * part * Math.min(1, age * 5);
                stage.glows.add(
                    [x, height, y, radius * size],
                    rgb(theme.main, 1.7 * swell * light, 1),
                );
            }
        };
    };
