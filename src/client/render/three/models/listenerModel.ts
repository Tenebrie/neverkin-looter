import * as THREE from 'three/webgpu';
import type { ListenerModel } from '../../renderer.ts';
import {
    color as shade,
    createBlock,
    createTube,
    darken,
    paintPlain,
} from '../garments/garmentShapes.ts';
import { mergeShapes } from '../loftShapes.ts';
import type { BuildModel } from '../modelParts.ts';

const CREAM = shade(0xb9c4a8);
const DARK = shade(0x14201f);
const AMBER = shade(0xf0c060);
const BARNACLE = shade(0x9a988a);
const SILK = shade(0x26222c);
const RIBBON = shade(0xb04a4a);

/** How far below the decks it is in metres: out of sight, up to its eyes, and all of its face. */
export const DEPTH = { away: -3.6, eyes: -1.02, face: -0.3 };
/** How long somebody has to stand still before it comes, in seconds. */
export const PATIENCE = 9;
/** How fast it gets to where it wants to be, as a share of the way per second. */
const PACE = { up: 0.8, down: 2.2 };
/** Any less than this in a second, and somebody is standing still, in metres. */
const STILL = 0.15;
/** How far it turns, in radians from south: never quite west, where the raft is, as the camera would miss its face. */
const TURN = { south: 0, west: -0.8 };
/** How far it leans back to see over the edge of the raft. */
const LEAN = 0.42;
const BLINK = { every: 6.5, seconds: 0.5 };

const createHead = (skin: THREE.Color) => {
    const barnacle = (x: number, y: number, z: number, size: number) =>
        createTube(
            [
                [0, 0, size, size, size],
                [size * 0.8, 0, size * 0.55, size * 0.55, size * 0.55],
            ],
            6,
            paintPlain(BARNACLE),
            { start: 0, end: -size * 0.3 },
        ).translate(x, y, z);
    return mergeShapes([
        createTube(
            [
                [-1.7, -0.2, 0.7, 0.8, 0.8],
                [-0.8, -0.1, 0.95, 1, 1.1],
                [-0.1, 0, 1.1, 1.05, 1.25],
                [0.45, 0, 1.08, 1, 1.22],
                [0.95, -0.05, 0.88, 0.85, 1],
                [1.3, -0.1, 0.5, 0.55, 0.62],
            ],
            12,
            (corner, normal, middle) =>
                paintPlain(normal.x > 0.35 && middle.y < 0.4 ? CREAM : skin)(
                    corner,
                    normal,
                    middle,
                ),
            { start: 0, end: 0.1 },
        ),
        // A mouth that is content with what it hears.
        ...[-2, -1, 0, 1, 2].map((part) =>
            createBlock(
                [1.12 - 0.05 * part ** 2, 0.16 + 0.03 * part ** 2, part * 0.21],
                [0.05, 0.035, 0.24],
                DARK,
                [part * -0.13, part * -0.26, 0],
            ),
        ),
        ...[-1, 1].map((side) =>
            createTube(
                [
                    [-0.22, 0, 0.21, 0.21, 0.23],
                    [0, 0, 0.27, 0.27, 0.31],
                    [0.22, 0, 0.21, 0.21, 0.23],
                ],
                9,
                paintPlain(darken(skin, 0.85)),
                { start: 0.07, end: 0.07 },
            ).translate(0.72, 0.72, side * 0.6),
        ),
        barnacle(-0.35, 1.18, 0.5, 0.11),
        barnacle(-0.5, 1.08, 0.66, 0.08),
        barnacle(-0.25, 1.05, -0.78, 0.1),
    ]);
};

/** It dressed up for the concert. */
const createHat = () =>
    mergeShapes([
        createTube(
            [
                [0, 0, 0.5, 0.5, 0.5],
                [0.05, 0, 0.52, 0.52, 0.52],
            ],
            12,
            paintPlain(SILK),
        ),
        createTube(
            [
                [0.05, 0, 0.325, 0.325, 0.325],
                [0.17, 0, 0.32, 0.32, 0.32],
            ],
            12,
            paintPlain(RIBBON),
        ),
        createTube(
            [
                [0.17, 0, 0.31, 0.31, 0.31],
                [0.62, 0, 0.35, 0.35, 0.35],
            ],
            12,
            paintPlain(SILK),
        ),
    ]);

const createEyes = () =>
    mergeShapes(
        [-1, 1].flatMap((side) => [
            createBlock([0.965, 0.72, side * 0.6], [0.05, 0.34, 0.36], AMBER),
            createBlock([0.985, 0.72, side * 0.6], [0.05, 0.28, 0.13], DARK),
        ]),
    );

const createLids = (skin: THREE.Color) =>
    mergeShapes(
        [-1, 1].map((side) =>
            createBlock([0.985, -0.18, side * 0.6], [0.09, 0.36, 0.38], darken(skin, 0.75)),
        ),
    );

/**
 * Something large and friendly that comes up when our character stays a while. When they walk about it
 * ducks to its eyes, and it leaves when they do.
 */
export const listener: BuildModel<ListenerModel> = (
    { waitsFor: { at, width, depth }, color },
    _random,
    { createMaterial },
) => {
    const painted = createMaterial(0xffffff);
    painted.vertexColors = true;
    const skin = shade(color);
    const body = new THREE.Group();
    const add = (shape: THREE.BufferGeometry, material: THREE.Material = painted) => {
        const mesh = new THREE.Mesh(shape, material);
        mesh.castShadow = mesh.receiveShadow = true;
        body.add(mesh);
        return mesh;
    };
    add(createHead(skin));
    const hat = add(createHat());
    hat.position.set(-0.05, 1.33, -0.1);
    hat.rotation.set(-0.14, 0, 0.05);
    add(createEyes(), new THREE.MeshBasicNodeMaterial({ vertexColors: true }));
    const lids = add(createLids(skin));
    // Its lids hang from their upper edge.
    lids.position.y = 0.9;
    // It is made to look along x, and everything that is placed faces south.
    const object = new THREE.Group();
    object.rotation.y = -Math.PI / 2;
    object.add(body);

    const focusHere = new THREE.Vector3();
    const stood = { x: Infinity, y: Infinity, since: 0 };
    let last: number | undefined;
    let height = DEPTH.away;
    let hasCome = false;
    let turned = TURN.west;
    return {
        moving: {
            object,
            update(clock, focus) {
                const step = Math.min(0.1, Math.max(0, clock - (last ?? clock)));
                last = clock;
                if (Math.hypot(focus.x - stood.x, focus.y - stood.y) > STILL)
                    Object.assign(stood, { x: focus.x, y: focus.y, since: clock });
                object.updateWorldMatrix(true, false);
                object.worldToLocal(focusHere.set(focus.x, 0, focus.y));
                // Ahead of it is south, and its right is west.
                const { x: south, z: west } = focusHere;
                const isThere =
                    Math.abs(-west - at.x) <= width / 2 && Math.abs(south - at.y) <= depth / 2;
                const rests = isThere && clock - stood.since >= PATIENCE;
                hasCome = isThere && (hasCome || rests);

                const wanted = rests ? DEPTH.face : hasCome ? DEPTH.eyes : DEPTH.away;
                const pace = wanted > height ? PACE.up : PACE.down;
                height += (wanted - height) * (1 - Math.exp(-step * pace));
                body.visible = height > DEPTH.away + 0.1;
                body.position.y = height + 0.035 * Math.sin(clock * 0.9);
                body.rotation.z = LEAN + 0.025 * Math.sin(clock * 0.6);

                const toThem = THREE.MathUtils.clamp(
                    Math.atan2(-west, south),
                    TURN.west,
                    TURN.south,
                );
                turned += (toThem - turned) * (1 - Math.exp(-step * 1.5));
                body.rotation.y = turned;
                const blink = Math.min(1, (clock % BLINK.every) / BLINK.seconds);
                lids.scale.y = 0.12 + 0.88 * Math.sin(Math.PI * blink);
            },
        },
    };
};
