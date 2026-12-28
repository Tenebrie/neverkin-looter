import type * as THREE from 'three/webgpu';
import { float, mix, mx_noise_float, vec3 } from 'three/tsl';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import type { Effect } from '../effects.ts';
import { createGlowingMaterial, four, rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

/** How far out each cut is, from the inner side of the swing to its edge, and how much of it there is. */
const CUTS = [
    { out: 0.2, much: 0.7 },
    { out: 0.52, much: 0.9 },
    { out: 0.84, much: 1 },
] as const;

/** Claws are there all at once, see `createBlades`. */
const NO_WEAPON = [0, 0, 0, 0] as const;

/** Three cuts next to each other, thin and white where the claws are, in their own colour behind, and then gone. */
export function createClaw(stage: Stage): Effect {
    const blades = stage.layer(createClawCuts(stage));

    return ({ position, facing, radius, arc, theme }, { seed }) => {
        const turn = Math.random() < 0.5 ? 1 : -1;
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        for (let i = 0; i < 12; i++) {
            const part = Math.random();
            const angle = facing + (part - 0.5) * arc * turn;
            const at = radius * between(0.6, 1);
            const onwards = angle + (Math.PI / 2) * turn;
            const speed = between(1.5, 5);
            stage.particles.emit('sparks', {
                position: [
                    position.x + Math.cos(angle) * at,
                    between(0.8, 1.4),
                    position.y + Math.sin(angle) * at,
                ],
                velocity: [Math.cos(onwards) * speed, between(0, 1.5), Math.sin(onwards) * speed],
                life: between(0.2, 0.5),
                size: between(0.014, 0.034),
                color: rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(1.5, 3.5)),
                ...{ drag: 4, gravity: 3, stretch: 0.03, delay: part * 0.1 },
            });
        }
        return ({ progress }) =>
            blades.add(
                [position.x, 1.3, position.y, facing],
                [radius, arc, 1, 1],
                [progress, seed, 1, turn],
                NO_WEAPON,
                hot,
                main,
            );
    };
}

const createClawCuts = ({ scene }: Stage) =>
    createBlades(scene, {
        width: 0.5,
        material: createGlowingMaterial(),
        paint({ u, v, behind, swept, progress, seed }) {
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const waver = mx_noise_float(vec3(u.mul(3), seed, progress)).mul(0.03);
            let core: THREE.Node<'float'> = float(0);
            let halo: THREE.Node<'float'> = float(0);
            for (const { out, much } of CUTS) {
                const off = v.sub(out).add(waver);
                const away = off.mul(off);
                core = core.add(away.mul(-1100).exp().mul(much));
                halo = halo.add(away.mul(-130).exp().mul(much));
            }
            const ends = ramp(0, 0.15, u).mul(ramp(1, 0.85, u));
            const left = swept.mul(progress.oneMinus().max(0).pow(1.4)).mul(ends);
            // White right behind the claws.
            const heat = behind.max(0).mul(-3).exp().mul(core).clamp(0, 1);
            return {
                color: mix(main.mul(1.3), hot.mul(2.2), heat),
                opacity: halo.mul(0.35).add(core).mul(left),
            };
        },
    });
