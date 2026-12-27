import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

/** How fast sound is here, in metres per second. */
const SPEED = 38;
/** How many waves follow each other, and how far apart. */
const WAVES = 4;
const APART = 2.4;
/** How far apart the lights of a wave are, in metres. */
const SPACING = 0.8;

/** Sound that rolls out across a part of a circle, in waves one behind the other, and takes the dust along. */
export const createBlare =
    (stage: Stage): Effect =>
    (effect) => {
        const { position, facing, arc, radius, theme } = effect;
        stage.flash(effect, 130, 0.4, 16);
        stage.shake(effect, 0.45);
        stage.wave(effect, radius);
        let age = 0;
        return (_, seconds) => {
            age += seconds;
            for (let wave = 0; wave < WAVES; wave++) {
                const out = age * SPEED - wave * APART;
                if (out <= 0.6 || out >= radius) continue;
                const part = out / radius;
                // Gone softly before it gets to the edge.
                const light = (1 - part) ** 1.2 * Math.min(1, out / 2) * (1 - wave * 0.18);
                const count = Math.ceil((out * arc) / SPACING);
                for (let i = 0; i < count; i++) {
                    const across = (i + 0.5) / count - 0.5;
                    const angle = facing + across * arc;
                    // Its ends are the weakest, so that nothing is cut off.
                    const side = 1 - Math.abs(across * 2) ** 4;
                    const at = [
                        position.x + Math.cos(angle) * out,
                        0.75 + Math.sin(out * 0.9 + i) * 0.12,
                        position.y + Math.sin(angle) * out,
                    ] as const;
                    stage.glows.add(
                        [...at, 0.75 + part * 0.7],
                        rgb(wave % 2 === 0 ? theme.main : theme.deep, 1.1 * light * side),
                    );
                    stage.glows.add([...at, 0.24], rgb(theme.hot, 1.5 * light * side));
                }
                if (Math.random() < seconds * 60 * 0.9) {
                    const angle = facing + between(-0.48, 0.48) * arc;
                    const [x, z] = [Math.cos(angle), Math.sin(angle)];
                    stage.particles.emit('sparks', {
                        position: [position.x + x * out, 0.2, position.y + z * out],
                        velocity: [x * between(4, 11), between(0.5, 3), z * between(4, 11)],
                        life: between(0.35, 0.8),
                        size: between(0.03, 0.07),
                        color: rgb(theme.hot, between(1, 2.5)),
                        drag: 3,
                        stretch: 0.04,
                    });
                }
            }
        };
    };
