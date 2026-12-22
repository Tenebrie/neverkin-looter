import * as THREE from 'three/webgpu';
import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import { createLoft, createUpright, mergeShapes, paintShape, ramp } from '../loftShapes.ts';
import type { Stage } from '../stage.ts';
import { between, createStream } from '../stage.ts';

const paint = new THREE.Color();
const CLOTH = new THREE.Color(0x4a4f8c);
const LAPEL = new THREE.Color(0xb9a6e8);
const SHIRT = new THREE.Color(0xe6e8f6);
const ROSE = new THREE.Color(0xd8568f);

/** As many as there can be players. */
const MOST = 4;

/** An evening suit with nobody in it: a jacket with tails, trousers, gloves and a hat. */
function createSuit(): THREE.BufferGeometry {
    const paintCloth = (corner: THREE.Vector3, normal: THREE.Vector3) => {
        const isShirt = normal.x > 0.6 && Math.abs(corner.z) < 0.07 && corner.y > 1.2;
        const isLapel = normal.x > 0.35 && Math.abs(corner.z) < 0.15 && corner.y > 1.15;
        return paint
            .copy(isShirt ? SHIRT : isLapel ? LAPEL : CLOTH)
            .multiplyScalar(1 - 0.35 * ramp(normal.y, 0, -0.9));
    };
    const plain = (color: THREE.Color) => (_corner: THREE.Vector3, normal: THREE.Vector3) =>
        paint.copy(color).multiplyScalar(1 - 0.35 * ramp(normal.y, 0, -0.9));
    const jacket = createUpright(
        [
            [0.95, 0, 0.13, 0.14, 0.18],
            [1.12, 0, 0.12, 0.12, 0.155],
            [1.35, 0.01, 0.16, 0.14, 0.22],
            [1.52, 0, 0.12, 0.13, 0.25],
            [1.58, 0, 0.07, 0.08, 0.1],
        ],
        10,
        { start: 0, end: 0 },
    );
    const legs = [-1, 1].map((side) =>
        createLoft(
            [
                { at: [0, 1, side * 0.08], size: [0.1, 0.09] },
                { at: [side * 0.06 + 0.04, 0.5, side * 0.1], size: [0.07, 0.065] },
                { at: [side * 0.14, 0.06, side * 0.1], size: [0.075, 0.06] },
            ],
            { up: [1, 0, 0], sides: 6, start: 0, end: 0.01 },
        ),
    );
    const tails = [-1, 1].map((side) =>
        createLoft(
            [
                { at: [-0.12, 1.05, side * 0.08], size: [0.02, 0.08] },
                { at: [-0.24, 0.72, side * 0.1], size: [0.015, 0.075] },
                { at: [-0.42, 0.45, side * 0.13], size: [0.01, 0.03] },
            ],
            { up: [1, 0, 0], sides: 4, start: 0, end: 0 },
        ),
    );
    // One hand on her back, and the other holding hers.
    const hands = [
        [0.5, 1.28, -0.12],
        [0.46, 1.48, 0.46],
    ] as const;
    const sleeves = hands.map(([x, y, z], index) =>
        createLoft(
            [
                { at: [0, 1.46, index ? 0.22 : -0.22], size: [0.07, 0.07] },
                { at: [0.18, index ? 1.4 : 1.2, index ? 0.42 : -0.36], size: [0.06, 0.06] },
                { at: [x - 0.03, y, z], size: [0.05, 0.05] },
            ],
            { up: [0, 1, 0.01], sides: 6, start: 0.02, end: 0 },
        ),
    );
    const gloves = hands.map(([x, y, z]) =>
        createLoft(
            [
                { at: [x - 0.02, y, z], size: [0.035, 0.04] },
                { at: [x + 0.09, y + 0.01, z], size: [0.02, 0.035] },
            ],
            { up: [0, 1, 0], sides: 5, start: 0.01, end: 0.03 },
        ),
    );
    // Where a head would be there is only its hat, and a rose where it would have a name.
    const hat = createUpright(
        [
            [1.9, 0, 0.2, 0.2, 0.18],
            [1.92, 0, 0.2, 0.2, 0.18],
            [1.925, 0, 0.12, 0.12, 0.11],
            [2.15, 0, 0.135, 0.135, 0.125],
        ],
        10,
        { start: 0, end: 0.004 },
    );
    const rose = createLoft(
        [
            { at: [0.13, 1.42, -0.13], size: [0.03, 0.03] },
            { at: [0.18, 1.43, -0.14], size: [0.035, 0.035] },
        ],
        { up: [0, 1, 0], sides: 6, start: 0.01, end: 0.02 },
    );
    return mergeShapes([
        paintShape(jacket, paintCloth),
        ...[...legs, ...tails, ...sleeves].map((shape) => paintShape(shape, plain(CLOTH))),
        ...gloves.map((shape) => paintShape(shape, plain(SHIRT))),
        paintShape(hat, (corner, normal) =>
            plain(corner.y > 1.925 && corner.y < 1.97 ? LAPEL : CLOTH)(corner, normal),
        ),
        paintShape(rose, plain(ROSE)),
    ]);
}

/** The partner she was missing. He keeps time, and always looks at her. */
export function createPartner(stage: Stage): Effect {
    const suit = createSuit();
    const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.55 });
    material.emissive.setHex(0x3a3570);
    const dancers = Array.from({ length: MOST }, () => {
        const mesh = new THREE.Mesh(suit, material);
        mesh.castShadow = true;
        // Always there, so that its shader is ready before the first dance.
        mesh.scale.setScalar(0.0001);
        mesh.frustumCulled = false;
        stage.scene.add(mesh);
        return mesh;
    });
    let used = 0;
    stage.layer({
        flush() {
            for (const mesh of dancers.slice(used)) mesh.scale.setScalar(0.0001);
            used = 0;
        },
    });

    return ({ theme }, { seed }) => {
        const began = stage.clock;
        const motes = createStream(14);
        let last: { x: number; y: number } | undefined;
        return ({ position, facing, progress }, seconds) => {
            const mesh = dancers[used++];
            const { x, y } = position;
            const age = stage.clock - began;
            const arriving = Math.min(1, age / 0.25);
            const leaving = Math.min(1, (1 - progress) * 14);
            // One, two, three, up on the first.
            const beat = Math.abs(Math.sin(age * 3.9));
            const [dx, dz] = last ? [x - last.x, y - last.y] : [0, 0];
            last = { x, y };
            if (mesh) {
                const size = 1.12 * arriving * leaving;
                mesh.scale.set(size, size * (0.97 + beat * 0.05), size);
                mesh.position.set(x, beat * 0.1, y);
                const pace = seconds > 0 ? 0.02 / seconds : 0;
                mesh.rotation.set(dz * pace, -facing, -dx * pace + Math.sin(age * 3.9) * 0.05);
            }
            stage.glows.add([x, 1.72, y, 0.4 * leaving], rgb(theme.main, 0.8 + beat * 0.5));
            for (let i = motes(seconds); i > 0; i--)
                stage.particles.emit('sparks', {
                    position: [x + between(-0.3, 0.3), 0.1, y + between(-0.3, 0.3)],
                    velocity: [0, between(0.4, 1.2), 0],
                    life: between(0.5, 1),
                    size: between(0.03, 0.06),
                    color: rgb(theme.main, between(0.8, 1.8)),
                    swirl: seed > 10 ? 0.6 : -0.6,
                });
        };
    };
}
