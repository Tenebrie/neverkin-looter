import * as THREE from 'three/webgpu';
import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import { createLoft } from '../loftShapes.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';
import { createTumblingThings } from '../tumblingThings.ts';

const PIECES = 42;
const GRAVITY = 13;
/** How fast it already falls where it begins, in metres per second. */
const SPEED = 3;
/** How long it takes to be there, and to be gone. */
const COMES = 0.12;
const GOES = 0.35;
/** Steel, rust and brass. */
const METALS = [0xccd3da, 0xaab3bd, 0xb06a42, 0xccd3da, 0xd0aa5c];

/** White, as every piece has a metal of its own. */
function whiten(shape: THREE.BufferGeometry): THREE.BufferGeometry {
    const { count } = shape.getAttribute('position');
    const white = new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3);
    return shape.setAttribute('color', white);
}

/** Flat things, about one unit wide, that lie on the ground as they are. */
const createPieceShapes = (): THREE.BufferGeometry[] => [
    // A nut.
    new THREE.LatheGeometry(
        [
            [0.24, -0.15],
            [0.5, -0.15],
            [0.5, 0.15],
            [0.24, 0.15],
            [0.24, -0.15],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
        6,
    )
        .toNonIndexed()
        .deleteAttribute('uv'),
    // An offcut of sheet metal, bent.
    createLoft(
        [
            { at: [-0.5, 0.12, 0], size: [0.05, 0.22] },
            { at: [0, -0.04, 0.05], size: [0.05, 0.34] },
            { at: [0.5, 0.1, -0.06], size: [0.05, 0.16] },
        ],
        { angles: [0.95, Math.PI - 0.95, Math.PI + 0.95, -0.95], start: 0, end: 0 },
    ),
    // A bolt.
    createLoft(
        [
            { at: [-0.5, 0, 0], size: [0.22, 0.22] },
            { at: [-0.28, 0, 0], size: [0.22, 0.22] },
            { at: [-0.27, 0, 0], size: [0.1, 0.1] },
            { at: [0.5, 0, 0], size: [0.1, 0.1] },
        ],
        { sides: 6, start: 0, end: 0 },
    ),
];

/**
 * Scrap metal rains on someone: it tumbles down, bounces off once, comes to lie flat and shrinks away. How much it
 * shines goes by how it is turned to the light above, so it glitters as it falls and is dull once it lies.
 */
export function createScrapRain(stage: Stage): Effect {
    const layers = createPieceShapes().map((shape) => {
        const flat = whiten(shape);
        flat.computeVertexNormals();
        return stage.layer(createTumblingThings(stage.scene, flat, 192));
    });

    return ({ position, radius }, { share }) => {
        const pieces = Array.from({ length: Math.ceil(PIECES * share) }, (_, index) => {
            const angle = between(0, Math.PI * 2);
            const from = radius * Math.sqrt(Math.random());
            const high = between(2.6, 4);
            const hop = between(0.15, 0.45);
            const begins = between(0, 0.4);
            const falls = (Math.sqrt(SPEED ** 2 + 2 * GRAVITY * high) - SPEED) / GRAVITY;
            return {
                ...{ begins, high, hop, falls },
                x: Math.cos(angle),
                z: Math.sin(angle),
                from,
                out: between(0.25, 0.8),
                hops: 2 * Math.sqrt((2 * hop) / GRAVITY),
                size: between(0.17, 0.32),
                spin: [between(7, 15), between(-4, 4), between(-11, 11)] as const,
                color: METALS[index % METALS.length] ?? 0xffffff,
                layer: layers[index % layers.length],
            };
        });
        let clock = 0;
        return (_effect, seconds) => {
            clock += seconds;
            for (const one of pieces) {
                const { falls, hops, hop, high, from, out, spin, size, color, layer } = one;
                const age = clock - one.begins;
                const lands = falls + hops;
                if (age <= 0 || age >= lands + GOES) continue;
                const bounced = Math.min(1, Math.max(0, (age - falls) / hops));
                const height =
                    age < falls
                        ? high - SPEED * age - (GRAVITY / 2) * age ** 2
                        : 4 * hop * bounced * (1 - bounced);
                const at = from + out * bounced;
                // Counted back from where it lies flat.
                const left = Math.max(0, lands - age);
                const [turnX, turnZ] = [spin[0] * left, spin[2] * left];
                const facing = Math.abs(Math.cos(turnX) * Math.cos(turnZ));
                const shine = left > 0 ? 2.4 * facing ** 12 * Math.min(1, left * 5) : 0;
                const gone = Math.max(0, (age - lands) / GOES);
                const grown = Math.min(1, age / COMES) * (1 - gone ** 2);
                layer?.add(
                    [
                        position.x + one.x * at,
                        Math.max(0, height) + size * 0.16,
                        position.y + one.z * at,
                        size * grown,
                    ],
                    [turnX, spin[1] * left + one.begins * 20, turnZ, 0],
                    rgb(color, 0.9 + shine),
                );
            }
        };
    };
}
