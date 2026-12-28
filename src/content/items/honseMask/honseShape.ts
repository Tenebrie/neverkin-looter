import * as THREE from 'three/webgpu';
import { createDryadOf } from '../../../client/render/three/dryadModel.ts';
import type { DryadLook } from '../../../client/render/three/dryadLooks.ts';
import { createLocks } from '../../../client/render/three/dryadLooks.ts';
import type { Paint, Ring } from '../../../client/render/three/loftShapes.ts';
import {
    createKnob,
    createLoft,
    mergeShapes,
    mute,
    paintShape,
    placeShape,
    ramp,
} from '../../../client/render/three/loftShapes.ts';

// The honse: the body of the deer that dryads have, with a horse's neck and head on it. Its head is a size too
// large and its eyes look two ways, as on a rubber mask.

const fur = mute(0x8f5630, 0.85, 1);
const dark = mute(0x8f5630, 0.75, 0.6);
const mane = new THREE.Color(0x1f1a1a);
const maneLight = new THREE.Color(0x3a302c);
const muzzle = mute(0xb08a72, 0.6, 0.85);
const white = new THREE.Color(0xe9e3d6);
const teeth = new THREE.Color(0xf0e6c4);
const gum = new THREE.Color(0x7a3b3b);
const black = new THREE.Color(0x0c0a0a);
/** Reused by every painter, which hands it back before the next call. */
const paint = new THREE.Color();

const paintPlain =
    (color: THREE.Color): Paint =>
    (_corner, normal) =>
        paint.copy(color).multiplyScalar(0.9 + 0.15 * normal.y);

const paintMane: Paint = (_corner, normal) =>
    paint.copy(mane).lerp(maneLight, ramp(normal.y, -0.2, 0.8));

/** Along its neck, from inside its shoulders to behind its ears. */
const NECK: readonly Ring[] = [
    { at: [-0.02, 0.06, 0], size: [0.2, 0.17] },
    { at: [0.12, 0.26, 0], size: [0.18, 0.135] },
    { at: [0.24, 0.48, 0], size: [0.145, 0.105] },
    { at: [0.33, 0.68, 0], size: [0.12, 0.09] },
    { at: [0.41, 0.82, 0], size: [0.1, 0.085] },
];
/** Tufts of its mane, along the back of its neck. */
const TUFTS = [0.02, 0.2, 0.38, 0.56, 0.74, 0.92];

function createNeck(): THREE.BufferGeometry {
    const neck = paintShape(
        createLoft(NECK, { up: [-1, 0.6, 0], sides: 8, start: 0, end: 0.04 }),
        (corner, normal) =>
            paint
                .copy(fur)
                .lerp(dark, ramp(-normal.x, 0.3, 0.9) * 0.6)
                .multiplyScalar(1 - 0.25 * ramp(corner.y, 0.3, 0.1)),
    );
    const line = new THREE.CatmullRomCurve3(NECK.map(({ at }) => new THREE.Vector3(...at)));
    const tufts = TUFTS.map((part, index) => {
        const at = line.getPoint(part);
        const ahead = line.getTangent(part);
        const back = new THREE.Vector3(-ahead.y, ahead.x, 0);
        const reach = NECK[Math.round(part * (NECK.length - 1))]?.size[0] ?? 0.12;
        // Half inside the neck, and falling a little to one side and then the other.
        const root = at.clone().addScaledVector(back, reach * 0.7);
        const side = index % 2 === 0 ? 0.035 : -0.035;
        const tip = root
            .clone()
            .addScaledVector(back, 0.13)
            .add(new THREE.Vector3(-0.03, -0.09, side));
        const middle = root.clone().lerp(tip, 0.5).addScaledVector(back, 0.03);
        return createLoft(
            [
                { at: root.toArray(), size: [0.1, 0.035] },
                { at: middle.toArray(), size: [0.1, 0.045] },
                { at: tip.toArray(), size: [0.055, 0.025] },
            ],
            { up: ahead.toArray(), sides: 5, start: 0, end: 0.05 },
        );
    });
    return mergeShapes([neck, paintShape(mergeShapes(tufts), paintMane)]);
}

/** What fills the space between its shoulders, where the others have a waist. */
const createBreast = () =>
    paintShape(
        createLoft(
            [
                { at: [-0.12, 0.08, 0], size: [0.17, 0.17] },
                { at: [0.04, 0.08, 0], size: [0.19, 0.18] },
                { at: [0.17, 0.05, 0], size: [0.15, 0.13] },
            ],
            { sides: 8, start: 0, end: 0.05 },
        ),
        (_corner, normal) => paint.copy(fur).multiplyScalar(0.92 + 0.12 * normal.y),
    );

/** From behind its brow to its nose. */
const SKULL: readonly Ring[] = [
    { at: [-0.12, 0.01, 0], size: [0.11, 0.095] },
    { at: [0.0, 0.03, 0], size: [0.155, 0.135] },
    { at: [0.14, -0.03, 0], size: [0.135, 0.12] },
    { at: [0.3, -0.13, 0], size: [0.09, 0.085] },
    { at: [0.43, -0.215, 0], size: [0.095, 0.095] },
    { at: [0.5, -0.26, 0], size: [0.075, 0.08] },
];
/** It hangs open. */
const JAW: readonly Ring[] = [
    { at: [0.06, -0.13, 0], size: [0.05, 0.075] },
    { at: [0.2, -0.26, 0], size: [0.042, 0.062] },
    { at: [0.34, -0.385, 0], size: [0.04, 0.07] },
    { at: [0.39, -0.42, 0], size: [0.03, 0.055] },
];
/** Which way its face points, and which way is up on it. */
const AHEAD = new THREE.Vector3(0.84, -0.54, 0);
const UPWARD = new THREE.Vector3(0.54, 0.84, 0);

/** A block with a bevel, such as a tooth, from a place towards another. */
const createTooth = (x: number, y: number, z: number, long: number) => {
    const root = new THREE.Vector3(x, y, z);
    const end = root.clone().addScaledVector(UPWARD, long);
    return createLoft(
        [
            { at: root.toArray(), size: [0.014, 0.019] },
            { at: end.toArray(), size: [0.012, 0.017] },
        ],
        { up: AHEAD.toArray(), sides: 4, start: 0, end: 0.004 },
    );
};

/** Round, unlike a knob. */
const createBall = (at: THREE.Vector3, radius: number) =>
    createLoft(
        [-0.75, -0.3, 0.3, 0.75].map((up) => {
            const wide = radius * Math.sqrt(1 - up ** 2);
            return { at: [at.x, at.y + up * radius, at.z], size: [wide, wide] };
        }),
        { up: [1, 0, 0], sides: 8, start: radius * 0.25, end: radius * 0.25 },
    );

function createHead(): THREE.BufferGeometry {
    const skull = paintShape(
        createLoft(SKULL, { up: UPWARD.toArray(), sides: 10, start: 0.03, end: 0.025 }),
        (corner, normal) => {
            paint.copy(fur).lerp(muzzle, ramp(corner.x, 0.3, 0.42));
            // A blaze down its face.
            const isFacingUp = ramp(normal.dot(UPWARD), 0.5, 0.85);
            paint.lerp(white, isFacingUp * ramp(Math.abs(corner.z), 0.075, 0.035));
            return paint.multiplyScalar(1 - 0.3 * ramp(-normal.y, 0.3, 0.9));
        },
    );
    const jaw = paintShape(
        createLoft(JAW, { up: UPWARD.toArray(), sides: 6, start: 0.02, end: 0.02 }),
        (corner, normal) =>
            normal.dot(UPWARD) > 0.6
                ? paint.copy(gum)
                : paint.copy(fur).lerp(muzzle, ramp(corner.x, 0.2, 0.32)),
    );
    const bite = [-0.044, 0, 0.044].flatMap((z) => [
        createTooth(0.44, -0.29, z, -0.05),
        createTooth(0.345, -0.365, z, 0.05),
    ]);
    // One eye is on the road. The other one is on you.
    const eyes = ([1, -1] as const).flatMap((side) => {
        const at = new THREE.Vector3(0.09, 0.075, side * 0.115);
        const look = side > 0 ? [0.75, 0.6, 0.55] : [0.25, -0.35, -1];
        const gaze = new THREE.Vector3(...look).normalize().multiplyScalar(0.046);
        const pupil = at.clone().add(gaze);
        return [
            paintShape(createBall(at, 0.066), paintPlain(white)),
            paintShape(createBall(pupil, 0.028), paintPlain(black)),
        ];
    });
    const nostrils = [-1, 1].map((side) =>
        paintShape(createKnob([0.485, -0.205, side * 0.045], 0.018), paintPlain(black)),
    );
    const ears = [-1, 1].map((side) =>
        paintShape(
            placeShape(
                createLoft(
                    [
                        { at: [0, -0.04, 0], size: [0.02, 0.035] },
                        { at: [0, 0.06, 0], size: [0.022, 0.045] },
                        { at: [0, 0.13, 0], size: [0.014, 0.028] },
                    ],
                    { up: [1, 0, 0], sides: 5, start: 0, end: 0.06 },
                ),
                [-0.07, 0.15, side * 0.07],
                [side * 0.25, 0, 0.1],
            ),
            (_corner, normal) => paint.copy(fur).lerp(dark, ramp(normal.x, 0.3, 0.8) * 0.8),
        ),
    );
    const forelock = [-0.03, 0.03].map((z) =>
        createLoft(
            [
                { at: [-0.08, 0.16, z * 0.5], size: [0.03, 0.035] },
                { at: [0.03, 0.195, z], size: [0.026, 0.035] },
                { at: [0.12, 0.135, z * 1.6], size: [0.014, 0.02] },
            ],
            { sides: 4, start: 0, end: 0.05 },
        ),
    );
    return mergeShapes([
        ...[skull, jaw, ...eyes, ...nostrils, ...ears],
        paintShape(mergeShapes(bite), paintPlain(teeth)),
        paintShape(mergeShapes(forelock), paintMane),
    ]);
}

/** It falls in an arch. As seen from its root, which is turned back. */
const createTail = () =>
    paintShape(
        createLoft(
            [
                { at: [0, -0.02, 0], size: [0.04, 0.04] },
                { at: [-0.03, 0.1, 0], size: [0.05, 0.05] },
                { at: [-0.18, 0.13, 0], size: [0.065, 0.07] },
                { at: [-0.43, 0.02, 0], size: [0.075, 0.08] },
                { at: [-0.62, -0.1, 0], size: [0.045, 0.05] },
            ],
            { up: [0, 1, 0], sides: 6, start: 0, end: 0.14 },
        ),
        paintMane,
    );

const LOOK: DryadLook = {
    build: { size: 1, shoulders: 1, waist: 1, hips: 1, belly: 1 },
    hair: (foliage) => [
        createLocks([[0, 0.3]], { ...foliage, leaf: maneLight, leafDark: mane, tip: maneLight }),
    ],
    beast: {
        coat: { fur, dark, under: dark, rump: fur, socks: [white], isSpotted: false },
        breast: createBreast,
        neck: createNeck,
        head: createHead,
        headAt: [0.45, 0.86, 0],
        tail: createTail,
    },
};

/** Not a dryad at all, but it runs like one. */
export const createHonse = createDryadOf(LOOK);
