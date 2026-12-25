import * as THREE from 'three/webgpu';
import type { FrogModel } from '../../renderer.ts';
import {
    color as shade,
    createBlock,
    createTube,
    darken,
    paintPlain,
} from '../garments/garmentShapes.ts';
import { mergeShapes } from '../loftShapes.ts';
import type { BuildModel } from '../modelParts.ts';

const CREAM = shade(0xd8d2a8);
const DARK = shade(0x24302a);
const PAD = shade(0x3f7a54);
const BOW_TIE = shade(0xb04a4a);

/** How large the lowest voice is, and how much smaller each semitone above it makes them. */
const SIZE = { lowest: 1.15, perNote: 0.035 };
/** How long a note takes, in seconds. */
const NOTE = 0.7;
/** The furthest it turns to look at somebody, in radians, and from how far. */
const LOOK = { turn: 0.7, distance: 9 };

const createBody = (green: THREE.Color, isBass: boolean) => {
    const skin = paintPlain(green);
    const leg = (side: number) => [
        createTube(
            [
                [0, 0, 0.24, 0.2, 0.12],
                [0.14, -0.02, 0.22, 0.2, 0.15],
                [0.28, -0.04, 0.1, 0.12, 0.08],
            ],
            7,
            paintPlain(darken(green, 0.86)),
            { start: 0, end: 0.02 },
        ).translate(-0.08, 0.03, side * 0.36),
        createBlock([0.2, 0.055, side * 0.4], [0.26, 0.05, 0.14], darken(green, 0.78)),
        createBlock([0.34, 0.05, side * 0.16], [0.14, 0.04, 0.11], darken(green, 0.78)),
    ];
    const eye = (side: number) => [
        createTube(
            [
                [0.5, 0.17, 0.09, 0.1, 0.09],
                [0.6, 0.17, 0.1, 0.1, 0.095],
                [0.68, 0.17, 0.05, 0.06, 0.05],
            ],
            7,
            skin,
            { end: 0.015 },
        ).translate(0, 0, side * 0.19),
        createBlock([0.265, 0.6, side * 0.2], [0.03, 0.085, 0.1], shade(0xe8c860)),
        createBlock([0.282, 0.6, side * 0.2], [0.02, 0.03, 0.085], DARK),
    ];
    const bowTie = [-1, 1].map((side) =>
        createBlock([0.4, 0.12, side * 0.07], [0.05, 0.11, 0.1], BOW_TIE, [side * 0.35, 0, 0]),
    );
    return mergeShapes([
        createTube(
            [
                [0.03, 0, 0.27, 0.32, 0.3],
                [0.14, 0.02, 0.36, 0.36, 0.38],
                [0.3, 0.06, 0.35, 0.32, 0.36],
                [0.43, 0.1, 0.33, 0.26, 0.33],
                [0.53, 0.1, 0.24, 0.2, 0.25],
            ],
            10,
            (corner, normal, middle) =>
                paintPlain(normal.x > 0.55 && middle.y < 0.36 ? CREAM : green)(
                    corner,
                    normal,
                    middle,
                ),
            { start: 0, end: 0.03 },
        ),
        createBlock([0.4, 0.4, 0], [0.05, 0.018, 0.34], DARK),
        ...[-1, 1].flatMap((side) => [...leg(side), ...eye(side)]),
        ...(isBass ? bowTie : []),
    ]);
};

/** Its throat, around its middle. */
const createThroat = () =>
    createTube(
        [
            [-0.12, 0, 0.07, 0.07, 0.09],
            [-0.05, 0, 0.13, 0.12, 0.16],
            [0.05, 0, 0.13, 0.12, 0.16],
            [0.12, 0, 0.07, 0.07, 0.09],
        ],
        9,
        paintPlain(CREAM),
        { start: 0.02, end: 0.02 },
    );

/** A leaf with a notch, as lily pads have. */
const createPad = () =>
    createTube(
        [
            [0, 0, 0.5, 0.5, 0.52],
            [0.035, 0, 0.54, 0.54, 0.56],
        ],
        11,
        paintPlain(PAD),
        { start: 0, end: 0 },
    );

/** A frog who sings when our character walks past, and watches them come. The lower its voice, the larger. */
export const frog: BuildModel<FrogModel> = (
    { voice: pitch, hears, color },
    random,
    { createMaterial },
) => {
    const painted = createMaterial(0xffffff);
    painted.vertexColors = true;
    const [pad, singer] = [new THREE.Group(), new THREE.Group()];
    const throat = new THREE.Mesh(createThroat(), painted);
    throat.position.set(0.36, 0.26, 0);
    singer.add(new THREE.Mesh(createBody(shade(color), pitch === 0), painted), throat);
    singer.position.y = 0.03;
    pad.add(new THREE.Mesh(createPad(), painted), singer);
    pad.traverse((one) => {
        if (one instanceof THREE.Mesh) one.castShadow = one.receiveShadow = true;
    });
    pad.scale.setScalar(SIZE.lowest - SIZE.perNote * pitch);
    // It is made to look along x, and everything that is placed faces south.
    const object = new THREE.Group();
    object.rotation.y = -Math.PI / 2;
    object.add(pad);

    const focusHere = new THREE.Vector3();
    const ahead = random() * 60;
    let last: number | undefined;
    let sangAt = -Infinity;
    let wasHere = true;
    let looking = 0;
    return {
        moving: {
            object,
            update(clock, focus) {
                const step = Math.min(0.1, Math.max(0, clock - (last ?? clock)));
                last = clock;
                object.updateWorldMatrix(true, false);
                object.worldToLocal(focusHere.set(focus.x, 0, focus.y));
                const { x, z } = focusHere;
                // Ahead of it is south, and its right is west.
                const isHere = hears.some(
                    ({ at, width, depth }) =>
                        Math.abs(-z - at.x) <= width / 2 && Math.abs(x - at.y) <= depth / 2,
                );
                if (isHere && !wasHere) sangAt = clock;
                wasHere = isHere;

                const sung = Math.min(1, Math.max(0, (clock - sangAt) / NOTE));
                const voice = Math.sin(Math.PI * sung ** 0.6);
                const breath = Math.sin((clock + ahead) * 2.1);
                throat.scale.setScalar(0.75 + 0.05 * breath + 1.1 * voice);
                singer.scale.set(
                    1 - 0.05 * voice,
                    1 + 0.13 * voice + 0.012 * breath,
                    1 + 0.03 * voice,
                );
                singer.rotation.z = 0.16 * voice;
                const isClose = Math.hypot(x, z) < LOOK.distance;
                const wanted = isClose
                    ? THREE.MathUtils.clamp(Math.atan2(-z, x), -LOOK.turn, LOOK.turn)
                    : 0;
                looking += (wanted - looking) * (1 - Math.exp(-step * 6));
                singer.rotation.y = looking;
            },
        },
    };
};
