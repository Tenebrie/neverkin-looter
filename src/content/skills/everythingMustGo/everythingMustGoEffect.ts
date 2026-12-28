import { createLoft, mergeShapes, paintShape } from '../../../client/render/three/loftShapes.ts';
import * as THREE from 'three/webgpu';
import type { Four } from '../../../client/render/three/instances.ts';
import { rgb } from '../../../client/render/three/instances.ts';
import { between, TAU } from '../../../client/render/three/stage.ts';
import { createTumblingThings } from '../../../client/render/three/tumblingThings.ts';
import type { SkillEffect } from '../../../client/render/three/skillEffects.ts';

const THINGS = 11;
/** The part of its time after which they are on the ground, and that at which they begin to go. */
const LANDED = 0.45;
const GOING = 0.7;

/** A bag, about one unit wide, with a handle on top. */
function createBagShape(): THREE.BufferGeometry {
    const corners = [0.6, Math.PI - 0.6, Math.PI + 0.6, -0.6];
    const sack = createLoft(
        [
            { at: [0, -0.42, 0], size: [0.24, 0.5] },
            { at: [0, 0.3, 0], size: [0.12, 0.42] },
        ],
        { up: [0, 0, 1], angles: corners, start: 0, end: 0 },
    );
    const handle = createLoft(
        [
            { at: [-0.2, 0.26, 0], size: [0.03, 0.03] },
            { at: [-0.14, 0.62, 0], size: [0.03, 0.03] },
            { at: [0.14, 0.62, 0], size: [0.03, 0.03] },
            { at: [0.2, 0.26, 0], size: [0.03, 0.03] },
        ],
        { up: [0, 0, 1], sides: 3 },
    );
    const white = new THREE.Color(0xffffff);
    const dark = new THREE.Color(0x8a8078);
    return mergeShapes([paintShape(sack, () => white, 0.1), paintShape(handle, () => dark)]);
}

/** Someone lets go of all that they carried: it flies to the edge of the area, bounces, and stays for a moment. */
export const everythingMustGoEffect: SkillEffect = {
    seconds: 1.5,
    kind: 'motion',
    create({ stage }) {
        const bags = stage.layer(createTumblingThings(stage.scene, createBagShape(), 64));

        return (effect, { seed }) => {
            const { position, radius, theme } = effect;
            const colors = [theme.hot, theme.main, theme.deep];
            const things = Array.from({ length: THINGS }, (_, index) => {
                const angle = (index / THINGS) * TAU + between(-0.25, 0.25);
                return {
                    x: Math.cos(angle),
                    z: Math.sin(angle),
                    far: radius * between(0.5, 1),
                    top: between(0.5, 1.5),
                    size: between(0.34, 0.56),
                    spin: [between(-9, 9), between(0, TAU), between(-9, 9)] as const,
                    lies: (Math.random() < 0.5 ? -1 : 1) * (Math.PI / 2 - 0.25),
                    color: rgb(colors[index % colors.length] ?? theme.main, between(0.75, 1.1)),
                };
            });
            stage.burst('smoke', 14, effect, {
                speed: [3, 7],
                up: [0.2, 1],
                color: () => rgb(0x9a9098, between(0.15, 0.35)),
                life: [0.4, 0.9],
                size: [0.4, 0.8],
                from: radius * 0.4,
                drag: 3.5,
            });
            stage.shake(effect, 0.2);

            const [hot, main] = [rgb(0xffe0d0), rgb(0xff4a30)];
            return ({ progress }) => {
                stage.rings.add(
                    [position.x, position.y, radius, 0],
                    [Math.min(1, progress * 2.2), seed, 1.4, 0],
                    hot,
                    main,
                );
                const flown = Math.min(1, progress / LANDED);
                const out = 1 - (1 - flown) ** 2;
                const left = 1 - Math.max(0, (progress - GOING) / (1 - GOING)) ** 2;
                for (const { x, z, far, top, size, spin, lies, color } of things) {
                    const hop = progress > LANDED ? Math.max(0, 1 - (progress - LANDED) * 6) : 0;
                    const height =
                        0.9 * (1 - flown) +
                        top * 4 * flown * (1 - flown) +
                        0.12 * Math.sin(hop * 3.1);
                    const turn: Four = [
                        lies * flown + spin[0] * (1 - out),
                        spin[1],
                        spin[2] * (1 - out) * 0.6,
                        0,
                    ];
                    const at = 0.4 + (far - 0.4) * out;
                    bags.add(
                        [
                            position.x + x * at,
                            height + size * 0.28,
                            position.y + z * at,
                            size * Math.max(0, left),
                        ],
                        turn,
                        color,
                    );
                }
            };
        };
    },
};
