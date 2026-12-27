import * as THREE from 'three/webgpu';
import type { CreateShape } from './actorModels.ts';
import { createBodice, createDancerOf } from './dancerModel.ts';
import { getGarment } from './garments/allGarments.ts';
import type { Paint } from './loftShapes.ts';
import {
    createBlade,
    createKnob,
    createLoft,
    createUpright,
    mergeShapes,
    mirrorShape,
    paintShape,
    ramp,
} from './loftShapes.ts';
import type { PersonBuild } from './personBuild.ts';
import { createPerson } from './personModel.ts';
import type { Anatomy, Garment, Growth, GrowingPlaces, PersonLook } from './personShapes.ts';
import { JOINTS } from './personShapes.ts';
import { createSpring } from './spring.ts';
import { createWitchOf } from './witchModel.ts';

// People who are birds: a raptor's head, wings folded behind the arms, a long tail, and talons. They share everything
// else with humans, so they fight and dress as those do.

const color = (hex: number) => new THREE.Color(hex);
const paint = new THREE.Color();
type Three = readonly [number, number, number];

/** What sets one kind of bird apart from the next. */
interface Plumage {
    /** Of the face, the throat and the front. */
    pale: THREE.Color;
    /** Of the top of the head, the arms and the upper wings. */
    main: THREE.Color;
    /** Of the long feathers. */
    dark: THREE.Color;
    /** Of the feathered part of the legs. */
    thighs: THREE.Color;
    /** Of the bare part of the legs, and the toes. */
    legs: THREE.Color;
    hands: THREE.Color;
    beak: { root: THREE.Color; tip: THREE.Color };
    /** Around the eyes. */
    lids: THREE.Color;
    /** What the tail shimmers in, from its root to its end. */
    shimmer: readonly [THREE.Color, THREE.Color, THREE.Color];
    /** How far down the face the colour of the head comes, in metres above its middle. */
    cap: number;
    /** Whether small dark marks are strewn over the main colour. */
    isSpeckled?: boolean;
    /** What stands up from the back of the head. */
    crest: () => THREE.BufferGeometry[];
}

const CLAW = color(0x17151c);
const EYE = color(0x120d12);
const GLINT = color(0xf4f1ff);

/** The same everywhere on a shape, darker where it looks down. */
const paintIn =
    (one: THREE.Color, dark = 0.35): Paint =>
    (_corner, normal) =>
        paint.copy(one).multiplyScalar(1 - dark * ramp(normal.y, 0, -0.9));

/** Dark in places that look random, and are always the same. */
const isMarked = ({ x, y, z }: THREE.Vector3) => {
    const at = Math.sin(x * 157.3 + y * 291.7 + z * 113.9) * 43758.5;
    return at - Math.floor(at) > 0.78;
};

/** The bare part of a leg: thin, straight, and ringed with scales. */
const paintScales =
    (legs: THREE.Color): Paint =>
    (_corner, normal, middle) =>
        paint
            .copy(legs)
            .multiplyScalar(
                (1 - 0.3 * ramp(normal.y, 0.1, -0.9)) *
                    (Math.floor(-middle.y / 0.035) % 2 === 0 ? 1 : 0.84),
            );

/** A feathered drumstick over a thin shank, painted by whoever is dressed in them. */
function createLimbs(): Anatomy['limbs'] {
    const drumstick = createUpright(
        [
            [0.04, 0, 0.078, 0.084, 0.066],
            [-0.06, 0.016, 0.09, 0.08, 0.068],
            [-0.15, 0.018, 0.083, 0.072, 0.062],
            [-0.25, 0.01, 0.063, 0.057, 0.05],
            [-0.34, 0.002, 0.042, 0.042, 0.038],
            [-0.41, 0, 0.026, 0.03, 0.027],
        ],
        8,
        { start: 0.01, end: 0.02 },
    );
    const shank = createUpright(
        [
            [0.02, 0, 0.021, 0.028, 0.023],
            [-0.06, 0.002, 0.019, 0.021, 0.018],
            [-0.2, 0.002, 0.016, 0.018, 0.016],
            [-0.34, 0.002, 0.018, 0.02, 0.017],
            [-JOINTS.leg, 0.004, 0.024, 0.026, 0.023],
        ],
        6,
        { start: 0.02, end: 0.02 },
    );
    const half = JOINTS.arm / 2;
    const upperArm = createUpright(
        [
            [-half + 0.005, 0, 0.032, 0.032, 0.03],
            [-half + 0.045, 0, 0.041, 0.041, 0.04],
            [0.04, 0, 0.03, 0.03, 0.029],
            [half, 0, 0.024, 0.024, 0.024],
        ],
        7,
        { start: 0.02, end: 0.02 },
    );
    const finger = (z: number, x: number, long: number) =>
        createLoft(
            [
                { at: [x, half + 0.035, z], size: [0.009, 0.009] },
                { at: [x + 0.008, half + 0.035 + long * 0.6, z * 1.3], size: [0.008, 0.008] },
                { at: [x + 0.002, half + 0.035 + long, z * 1.35], size: [0.005, 0.005] },
            ],
            { up: [1, 0, 0], sides: 5, start: 0, end: 0.02 },
        );
    const lowerArm = mergeShapes([
        createUpright(
            [
                [-half, 0, 0.026, 0.026, 0.026],
                [-0.07, 0, 0.029, 0.03, 0.028],
                [0.04, 0, 0.022, 0.022, 0.021],
                [half - 0.02, 0, 0.017, 0.017, 0.016],
                [half + 0.01, 0, 0.024, 0.022, 0.017],
                [half + 0.045, 0, 0.022, 0.019, 0.014],
            ],
            7,
            { start: 0.02, end: 0.01 },
        ),
        finger(-0.011, 0.012, 0.06),
        finger(0, 0.014, 0.066),
        finger(0.011, 0.012, 0.06),
        finger(0.004, 0.034, 0.035),
    ]);
    return { thigh: drumstick, shin: shank, upperArm, lowerArm };
}

/** Feathers in a ring, which hide where the feathered part of a leg ends and the bare one begins. */
const createCuff = (thighs: THREE.Color): THREE.BufferGeometry[] =>
    Array.from({ length: 8 }, (_, index) => {
        const around = (index / 8) * Math.PI * 2;
        const [x, z] = [Math.cos(around), Math.sin(around)];
        const long = 0.44 + (index % 2) * 0.03;
        return paintShape(
            createBlade([x * 0.035, -0.31, z * 0.032], [x * 0.04, -long, z * 0.036], 0.026, [
                x,
                0,
                z,
            ]),
            paintIn(thighs),
        );
    });

/** Three toes ahead and one behind, each with a claw. Measured from the heel, as `PersonPart` says. */
function createTalons({ legs }: Plumage): THREE.BufferGeometry[] {
    const ground = -(JOINTS.hip - JOINTS.leg);
    const toe = (angle: number, length: number): THREE.BufferGeometry[] => {
        const [x, z] = [Math.cos(angle), Math.sin(angle)];
        const at = (out: number, up: number): Three => [x * out, ground + up, z * out];
        const scales = createLoft(
            [
                { at: at(0.005, 0.062), size: [0.026, 0.024] },
                { at: at(length * 0.35, 0.047), size: [0.021, 0.02] },
                { at: at(length * 0.62, 0.026), size: [0.019, 0.019] },
                { at: at(length * 0.86, 0.026), size: [0.02, 0.018] },
                { at: at(length, 0.023), size: [0.014, 0.013] },
            ],
            { up: [0, 1, 0], sides: 6, start: 0.01, end: 0.004 },
        );
        const claw = createLoft(
            [
                { at: at(length * 0.93, 0.032), size: [0.014, 0.011] },
                { at: at(length + 0.032, 0.041), size: [0.012, 0.009] },
                { at: at(length + 0.062, 0.024), size: [0.007, 0.006] },
            ],
            { up: [0, 1, 0], sides: 5, start: 0.004, end: 0.026 },
        );
        return [
            paintShape(scales, (_corner, normal, middle) =>
                paint
                    .copy(legs)
                    .multiplyScalar(
                        (1 - 0.4 * ramp(normal.y, 0.2, -0.9)) *
                            (Math.floor(Math.hypot(middle.x, middle.z) / 0.03) % 2 ? 0.86 : 1),
                    ),
            ),
            paintShape(claw, paintIn(CLAW, 0.1), 0.02),
        ];
    };
    return [
        ...toe(0, 0.16),
        ...toe(0.62, 0.135),
        ...toe(-0.62, 0.135),
        ...toe(Math.PI, 0.075),
        paintShape(createKnob([0.004, ground + 0.07, 0], 0.03), paintIn(legs)),
    ];
}

/** Small, with a short hooked beak, and large dark eyes under brows. */
function createHead(plumage: Plumage): THREE.BufferGeometry {
    const { pale, main, dark, beak, lids, cap, isSpeckled } = plumage;
    const skull = createUpright(
        [
            [-0.17, 0, 0.055, 0.075, 0.062],
            [-0.115, 0.008, 0.088, 0.092, 0.084],
            [-0.055, 0.012, 0.112, 0.112, 0.106],
            [0, 0.012, 0.122, 0.125, 0.117],
            [0.045, 0.008, 0.116, 0.128, 0.113],
            [0.085, -0.004, 0.092, 0.115, 0.093],
            [0.115, -0.02, 0.05, 0.075, 0.055],
        ],
        14,
        { start: 0.01, end: 0.012 },
    );
    const eyeAt = (side: number): Three => [0.095, 0.012, side * 0.068];
    const face = paintShape(skull, (corner, normal, middle) => {
        // Over the brow and down behind the eyes.
        const isTop = middle.y > cap + ramp(middle.x, -0.02, 0.1) * 0.035;
        const isBack = middle.x < -0.035;
        const own = isTop || isBack ? main : pale;
        return paint
            .copy(isSpeckled && own === main && isMarked(middle) ? dark : own)
            .multiplyScalar(
                1 - 0.3 * ramp(normal.y, -0.1, -0.9) - 0.1 * ramp(corner.y, -0.1, -0.17),
            );
    });
    const bill = [
        createLoft(
            [
                { at: [0.092, 0.004, 0], size: [0.03, 0.04], below: 0.034 },
                { at: [0.128, -0.004, 0], size: [0.03, 0.031], below: 0.028 },
                { at: [0.152, -0.018, 0], size: [0.024, 0.02], below: 0.02 },
                { at: [0.164, -0.04, 0], size: [0.013, 0.011] },
            ],
            { up: [0.35, 1, 0], sides: 8, start: 0, end: 0.024 },
        ),
        createLoft(
            [
                { at: [0.09, -0.036, 0], size: [0.014, 0.034] },
                { at: [0.13, -0.041, 0], size: [0.01, 0.018] },
            ],
            { up: [0, 1, 0], sides: 6, start: 0, end: 0.014 },
        ),
    ].map((one) =>
        paintShape(one, (corner, normal) =>
            paint
                .copy(beak.root)
                .lerp(beak.tip, ramp(corner.x, 0.128, 0.158))
                .multiplyScalar(1 - 0.3 * ramp(normal.y, 0, -0.9)),
        ),
    );
    const eyes = [-1, 1].flatMap((side) => {
        const [x, y, z] = eyeAt(side);
        const out = [0.62, 0.02, side * 0.78] as const;
        /** `far` out of the eye, and `on` along it, away from the beak. */
        const along = (far: number, up = 0, on = 0): Three => [
            x + out[0] * far - Math.abs(out[2]) * on,
            y + up,
            z + out[2] * far + side * out[0] * on,
        ];
        const disc = (inner: number, outer: number, tall: number, wide: number) =>
            createLoft(
                [
                    { at: along(inner), size: [tall, wide] },
                    { at: along(outer), size: [tall * 0.86, wide * 0.88] },
                ],
                { up: [0, 1, 0], sides: 12, start: 0, end: 0.004 },
            );
        const lid = disc(-0.02, 0.004, 0.047, 0.05);
        const ball = disc(-0.012, 0.012, 0.034, 0.036);
        const glint = createLoft(
            [
                { at: along(0.01, 0.012), size: [0.009, 0.008] },
                { at: along(0.0175, 0.012), size: [0.007, 0.006] },
            ],
            { up: [0, 1, 0], sides: 5, start: 0, end: 0 },
        );
        // A line along the upper lid, which ends in lashes.
        const line = createLoft(
            [-1, -0.55, 0, 0.55, 1].map((on) => ({
                at: along(0.013 - 0.006 * on * on, 0.037 - 0.022 * on * on, on * 0.04),
                size: [0.004 + 0.003 * (1 - on * on), 0.007] as const,
            })),
            { up: [0, 1, 0], sides: 5, start: 0.004, end: 0.004 },
        );
        const lashes = [0, 1, 2].map((index) => {
            const far = along(0, 0.026 - index * 0.013, 0.036);
            return createBlade(
                far,
                [far[0] - 0.03, far[1] + 0.022 - index * 0.012, far[2] + side * 0.026],
                0.008,
                [0, 1, 0],
            );
        });
        return [
            paintShape(lid, paintIn(lids, 0.15), 0.03),
            paintShape(ball, () => paint.copy(EYE), 0),
            paintShape(glint, () => paint.copy(GLINT), 0),
            ...[line, ...lashes].map((one) => paintShape(one, () => paint.copy(CLAW), 0)),
        ];
    });
    // Cheeks and throat, down over where the neck begins.
    const cheeks = [0, 1].flatMap((row) =>
        Array.from({ length: 12 }, (_, index) => {
            const around = ((index + row * 0.5) / 12) * Math.PI * 2;
            const [x, z] = [Math.cos(around), Math.sin(around)];
            const [reach, top] = row === 0 ? [0.074, -0.125] : [0.099, -0.075];
            return paintShape(
                createBlade(
                    [0.006 + x * reach, top, z * reach],
                    [x * (reach - 0.012), top - 0.07, z * (reach - 0.014)],
                    0.032,
                    [x, 0.2, z],
                ),
                paintIn(x < -0.3 ? main : pale),
            );
        }),
    );
    return mergeShapes([face, ...bill, ...eyes, ...cheeks]);
}

/** A feathered neck, and a ruff that lies over whatever is worn below it. */
function createNeck({ pale, main }: Plumage): THREE.BufferGeometry[] {
    const neck = createUpright(
        [
            [0.5, 0, 0.078, 0.084, 0.1],
            [0.56, 0, 0.064, 0.07, 0.074],
            [0.63, 0.002, 0.054, 0.062, 0.058],
            [0.7, 0.003, 0.051, 0.06, 0.055],
            [0.7 + NECK, 0.003, 0.056, 0.07, 0.062],
        ],
        10,
        { start: 0, end: 0 },
    );
    const paintNeck: Paint = (_corner, normal, middle) =>
        paint
            .copy(middle.x < -0.02 ? main : pale)
            .multiplyScalar(1 - 0.3 * ramp(normal.y, 0, -0.9));
    const ruff = [0, 1].flatMap((row) =>
        Array.from({ length: 13 }, (_, index) => {
            const around = ((index + row * 0.5) / 13) * Math.PI * 2;
            const [x, z] = [Math.cos(around), Math.sin(around)];
            const out = row === 0 ? 1.12 : 0.9;
            const top = row === 0 ? 0.57 : 0.63;
            const long = 0.1 + 0.05 * Math.max(0, x) + (index % 3) * 0.012;
            return paintShape(
                createBlade(
                    [x * 0.06 * out, top, z * 0.066 * out],
                    [x * 0.1 * out, top - long, z * 0.122 * out],
                    0.03,
                    [x, 0.5, z],
                ),
                paintNeck,
            );
        }),
    );
    return [paintShape(neck, paintNeck), ...ruff];
}

/** Short feathers that point down an arm, from the shoulder or the elbow, which are at -y. */
function createSleeve(plumage: Plumage, isLower: boolean): THREE.BufferGeometry[] {
    const { main, dark } = plumage;
    const rows = isLower ? [-0.12, -0.05, 0.02] : [-0.12, -0.03, 0.06];
    return rows.flatMap((y, row) =>
        Array.from({ length: 6 }, (_, index) => {
            const around = ((index + (row % 2) * 0.5) / 6) * Math.PI * 2;
            const [x, z] = [Math.cos(around), Math.sin(around)];
            const reach = isLower ? 0.027 - row * 0.002 : 0.037 - row * 0.004;
            // Those behind the arm are longer, as in the edge of a wing.
            const long = 0.1 + 0.05 * Math.max(0, -x);
            return paintShape(
                createBlade(
                    [x * reach, y, z * reach],
                    [x * (reach + 0.022 + 0.03 * Math.max(0, -x)), y + long, z * (reach + 0.016)],
                    0.028,
                    [x, 0, z],
                ),
                paintIn(isLower && row === rows.length - 1 ? dark : main),
            );
        }),
    );
}

/** One wing, folded: short feathers over longer ones, from the shoulder down. Made for the right side. */
function createWing({ main, dark, pale, isSpeckled }: Plumage): THREE.BufferGeometry {
    /** Rows from below to above: how many feathers, how long the first and the last are, and how far out they lie. */
    const rows = [
        { count: 7, long: [0.98, 0.5], width: 0.05, out: 0, one: dark },
        { count: 6, long: [0.56, 0.32], width: 0.05, out: 0.014, one: main },
        { count: 5, long: [0.32, 0.18], width: 0.05, out: 0.028, one: main },
    ] as const;
    const feathers = rows.flatMap(({ count, long: [first, last], width, out, one }, row) =>
        Array.from({ length: count }, (_, index) => {
            const part = index / (count - 1);
            const length = first + (last - first) * part;
            // The longest are on the outside, and all of them point down and a little back.
            const from: Three = [
                -0.02 - part * 0.05,
                -0.02 - row * 0.005,
                0.045 - part * 0.1 + out,
            ];
            const to: Three = [
                -0.12 - part * 0.06 - length * 0.14,
                -length,
                0.1 - part * 0.15 + out + length * 0.05,
            ];
            return paintShape(
                createBlade(from, to, width, [-0.55, 0, 0.83]),
                (_corner, normal, middle) => {
                    const isTip = -middle.y > length * 0.6;
                    const own = isSpeckled && isMarked(middle) ? dark : one;
                    return paint
                        .copy(own)
                        .lerp(pale, isTip && row > 0 ? 0.35 : 0)
                        .multiplyScalar(1 - 0.25 * ramp(normal.y, 0, -0.9));
                },
            );
        }),
    );
    // Where it grows from.
    const shoulder = createLoft(
        [
            { at: [0.01, 0.035, 0.02], size: [0.04, 0.045] },
            { at: [-0.03, -0.03, 0.03], size: [0.045, 0.07] },
            { at: [-0.06, -0.13, 0.03], size: [0.03, 0.06] },
        ],
        { up: [-1, 0, 0.6], sides: 7, start: 0.03, end: 0.05 },
    );
    return mergeShapes([paintShape(shoulder, paintIn(main)), ...feathers]);
}

/** How long each part of the tail is, from its root on, and how many feathers begin in it. */
const TAIL = { parts: 4, long: 0.23, feathers: 5 };

/** One part of the tail, which hangs along -y from where the one before it ends. */
function createTailPart({ shimmer, dark }: Plumage, part: number): THREE.BufferGeometry {
    const [root, middle, end] = shimmer;
    const { parts, long, feathers } = TAIL;
    const shapes = Array.from({ length: feathers }, (_, index) => {
        const aside = index - (feathers - 1) / 2;
        // The ones in the middle are the longest, and only they reach the end.
        const last = parts - Math.abs(aside) * 0.75;
        if (part >= last) return undefined;
        const isEnd = part + 1 >= last;
        const spread = (at: number) => aside * (0.02 + at * 0.018);
        const wide = (at: number) => 0.03 + 0.012 * Math.sin((at / last) * Math.PI);
        const reach = Math.min(1, last - part);
        const lies = -0.012 * Math.abs(aside);
        return paintShape(
            createLoft(
                [
                    { at: [lies, 0.02, spread(part)], size: [0.006, wide(part)] },
                    {
                        at: [lies, -long * reach * 0.6, spread(part + reach * 0.6)],
                        size: [0.006, wide(part + 0.6)],
                    },
                    {
                        at: [lies, -long * reach, spread(part + reach)],
                        size: isEnd ? [0.003, 0.012] : [0.006, wide(part + 1)],
                    },
                ],
                { up: [-1, 0, 0], sides: 4, start: 0, ...(isEnd && { end: 0.07 }) },
            ),
            (corner, normal) => {
                const at = (part - corner.y / long) / parts;
                paint
                    .copy(root)
                    .lerp(middle, ramp(at, 0, 0.5))
                    .lerp(end, ramp(at, 0.5, 1));
                return paint.lerp(dark, 0.45 * ramp(normal.x, -0.2, 0.8));
            },
            0.1,
        );
    });
    return mergeShapes(shapes.filter((one) => one !== undefined));
}

/** Folded wings that lift when they run or jump, and a tail that trails behind them. */
const growPlumage =
    (plumage: Plumage): Anatomy['grow'] =>
    ({ chest, pelvis }: GrowingPlaces, material) => {
        const wingShape = createWing(plumage);
        const wings = [-1, 1].map((side) => {
            const wing = new THREE.Group();
            wing.position.set(-0.08, 0.5, side * 0.065);
            wing.add(
                new THREE.Mesh(side < 0 ? mirrorShape(wingShape.clone()) : wingShape, material),
            );
            chest.add(wing);
            return { wing, side };
        });
        const parts: THREE.Group[] = [];
        for (let index = 0; index < TAIL.parts; index++) {
            const part = new THREE.Group();
            if (index === 0) part.position.set(-0.09, 0.06, 0);
            else part.position.y = -TAIL.long;
            part.add(new THREE.Mesh(createTailPart(plumage, index), material));
            (parts[index - 1] ?? pelvis).add(part);
            parts.push(part);
        }
        const open = createSpring(2.6, 0.6, 1.2);
        const lifts = parts.map((_, index) => createSpring(2.2 - index * 0.3, 0.45, 1));
        const swings = parts.map((_, index) => createSpring(1.6 - index * 0.2, 0.35, 0.7));
        return ({ clock, step, pace, ahead, aside, rise }: Growth) => {
            const spread = open.update(pace * 0.3 + Math.min(1, rise * 2.5), 0, step);
            const breath = Math.sin(clock * 1.9) * 0.012;
            for (const { wing, side } of wings)
                wing.rotation.set(
                    -side * (0.05 + breath + spread * 0.75),
                    side * spread * 0.35,
                    -spread * 0.3,
                );
            for (const [index, part] of parts.entries()) {
                // It hangs away from the legs, more so when the wind of running is under it.
                const rest = index === 0 ? 0.46 : 0.07;
                const wind = Math.max(0, ahead) * (index === 0 ? 0.035 : 0.012) + rise * 0.25;
                const wave = Math.sin(clock * 1.3 - index * 0.8) * 0.035 * (1 + pace);
                part.rotation.z = -(lifts[index]?.update(rest + wind + wave, 0, step) ?? rest);
                part.rotation.x =
                    swings[index]?.update(
                        aside * -0.035 + Math.sin(clock * 0.9 - index * 0.7) * 0.04,
                        0,
                        step,
                    ) ?? 0;
            }
        };
    };

/** Long black quills, loose, as if she had put them behind her ear. */
const createQuills = (dark: THREE.Color, pale: THREE.Color) => () => [
    ...Array.from({ length: 7 }, (_, index) => {
        const side = index % 2 === 0 ? 1 : -1;
        const up = 0.95 - index * 0.2;
        const long = 0.24 + (index % 3) * 0.035;
        const from: Three = [-0.07 - index * 0.006, 0.09 - index * 0.022, side * 0.035];
        const to: Three = [
            from[0] - Math.cos(up) * long,
            from[1] + Math.sin(up) * long,
            side * (0.06 + index * 0.012),
        ];
        const middle: Three = [
            from[0] + (to[0] - from[0]) * 0.45,
            from[1] + (to[1] - from[1]) * 0.45,
            from[2] + (to[2] - from[2]) * 0.45,
        ];
        return paintShape(
            mergeShapes([
                createLoft(
                    [
                        { at: from, size: [0.004, 0.004] },
                        { at: middle, size: [0.004, 0.004] },
                    ],
                    { up: [0, 1, 0], sides: 4, start: 0, end: 0 },
                ),
                createBlade(middle, to, 0.026, [0, 0.3, 1]),
            ]),
            paintIn(dark, 0.1),
        );
    }),
    ...createNape(pale)(),
];

/** Short feathers that stand off the back of the head. */
const createNape = (one: THREE.Color) => () =>
    Array.from({ length: 9 }, (_, index) => {
        const side = (index % 3) - 1;
        const row = Math.floor(index / 3);
        const y = 0.075 - row * 0.06;
        return paintShape(
            createBlade(
                [-0.085 - row * 0.01, y, side * 0.05],
                [-0.175 - row * 0.008, y - 0.045 - row * 0.012, side * 0.07],
                0.03,
                [-0.4, 1, 0],
            ),
            paintIn(one),
        );
    });

/** A band around the head with a crescent on the brow. */
const createCirclet = (one: THREE.Color): THREE.BufferGeometry[] => {
    const band = Array.from({ length: 13 }, (_, index) => {
        const around = (index / 12 - 0.5) * Math.PI * 1.5;
        return {
            at: [0.012 + Math.cos(around) * 0.122, 0.07, Math.sin(around) * 0.112] as const,
            size: [0.006, 0.004] as const,
        };
    });
    const moon = Array.from({ length: 7 }, (_, index) => {
        const part = index / 6;
        const angle = Math.PI * (0.95 + part * 1.1);
        return {
            at: [0.13, 0.094 + Math.sin(angle) * 0.02, Math.cos(angle) * 0.022] as const,
            size: [0.005, 0.001 + 0.007 * Math.sin(part * Math.PI)] as const,
        };
    });
    return [
        createLoft(band, { up: [0, 1, 0], sides: 4, start: 0, end: 0 }),
        createLoft(moon, { up: [1, 0, 0], sides: 4, start: 0.003, end: 0.003 }),
    ].map((shape) => paintShape(shape, () => paint.copy(one), 0.03));
};

const SECRETARY: Plumage = {
    ...{ pale: color(0xd9d3cb), main: color(0x9b979a), dark: color(0x1c1b25) },
    ...{ thighs: color(0x1b1a22), legs: color(0xc4745c), hands: color(0x35313a) },
    beak: { root: color(0xd98a35), tip: color(0x8d8a90) },
    lids: color(0xd08663),
    shimmer: [color(0x2b2a3c), color(0x5f6f9e), color(0xb9c6ee)],
    cap: 0.062,
    crest: createQuills(color(0x1c1b25), color(0xbdb7b4)),
};
const GYRFALCON: Plumage = {
    ...{ pale: color(0xe4deea), main: color(0xb9adc6), dark: color(0x4a4258) },
    ...{ thighs: color(0xb9adc6), legs: color(0xb3a5bb), hands: color(0x53495f) },
    beak: { root: color(0x8fa6b5), tip: color(0x23212b) },
    lids: color(0x9a7fae),
    shimmer: [color(0x7d6a96), color(0xa98fd6), color(0xe6d6ff)],
    ...{ cap: 0.05, isSpeckled: true },
    crest: () => [...createNape(color(0xb9adc6))(), ...createCirclet(color(0xd8cda8))],
};
const HAWK: Plumage = {
    ...{ pale: color(0xddd6cc), main: color(0x474a60), dark: color(0x20212e) },
    ...{ thighs: color(0x2a2b3a), legs: color(0x5a5b6c), hands: color(0x2c2d3a) },
    beak: { root: color(0x2b2b35), tip: color(0x14141a) },
    lids: color(0x23242f),
    shimmer: [color(0x24352f), color(0x3f7f5f), color(0xb4d68a)],
    cap: 0.035,
    crest: createNape(color(0x474a60)),
};

/** A head taller than a human, and narrower all over. */
const HER_BUILD: PersonBuild = {
    ...{ size: 1.24, shoulders: 0.72, waist: 0.72, hips: 0.72 },
    ...{ belly: 0.95, depth: 0.76 },
};
/** How much longer her neck is than a human's, in metres. */
const NECK = 0.07;

function createLook(plumage: Plumage, clothes: readonly Garment[]): PersonLook {
    const { pale, main, thighs, legs, hands, crest } = plumage;
    const paintScale = paintScales(legs);
    return {
        build: HER_BUILD,
        skin: pale,
        anatomy: {
            createHead: () => createHead(plumage),
            limbs: createLimbs(),
            down: {
                upperArm: createSleeve(plumage, false),
                lowerArm: createSleeve(plumage, true),
                thigh: createCuff(thighs),
            },
            crouch: 0.075,
            neck: NECK,
            grow: growPlumage(plumage),
        },
        under: {
            hips: () => paint.copy(thighs),
            chest: (_corner, _normal, middle) => paint.copy(middle.x < -0.03 ? main : pale),
            thigh: () => paint.copy(thighs),
            shin: (corner, normal, middle) => paintScale(corner, normal, middle),
            upperArm: () => paint.copy(main),
            lowerArm: (_corner, _normal, middle) => paint.copy(middle.y > 0.08 ? hands : main),
        },
        hair: {
            chest: createNeck(plumage),
            crest: crest(),
            foot: createTalons(plumage),
        },
        clothes,
    };
}

/** Built when the first one appears, and shared by all of them. */
const share = (create: () => PersonLook) => {
    let look: PersonLook | undefined;
    return () => (look ??= create());
};

export const createBirdDancer: CreateShape = createDancerOf(
    share(() => createLook(SECRETARY, [{ ...createBodice(0.009), isUsual: true }])),
    // Short enough for everyone to see what she stands on.
    { waist: [0.092, 0.112], length: 0.74 },
);
export const createBirdHexdealer: CreateShape = createWitchOf(
    share(() =>
        createLook(GYRFALCON, [
            getGarment('capedBodice', 0x4b3a5c, 0x94743f),
            getGarment('splitSkirt', 0x4b3a5c, 0x94743f),
            getGarment('deckBelt', 0x33261f, 0x74434f),
        ]),
    ),
);
const getWardenLook = share(() =>
    createLook(HAWK, [
        getGarment('capedBodice', 0x36503f, 0x8a7443),
        getGarment('splitSkirt', 0x36503f, 0x8a7443),
    ]),
);
export const createBirdWarden: CreateShape = (_model, _radius, createMaterial) => {
    const painted = createMaterial(0xffffff);
    painted.vertexColors = true;
    return { ...createPerson(getWardenLook(), painted), materials: [painted] };
};
