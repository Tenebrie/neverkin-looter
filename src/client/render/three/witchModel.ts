import * as THREE from 'three/webgpu';
import type { CreateShape } from './actorModels.ts';
import type { Paint } from './loftShapes.ts';
import {
    createLoft,
    createUpright,
    mergeShapes,
    mute,
    paintShape,
    placeShape,
    ramp,
} from './loftShapes.ts';
import type { Gesture } from './personModel.ts';
import { createPerson } from './personModel.ts';
import type { PersonLook } from './personShapes.ts';
import { paintPlain } from './personShapes.ts';

/** Muted colours: the light around her brings the rest, see docs/artDirection.md. */
const color = (hex: number) => new THREE.Color(hex);
const INK = color(0x2a1f33);
const LINING = color(0x8a4a5e);
const BLOUSE = color(0xd8cbb8);
const BRASS = color(0xb58d48);
const LEATHER = color(0x33261f);
const COPPER = color(0xa9532b);
const COPPER_DARK = color(0x6b2f1c);
const STRIPES = [color(0xcbbfae), color(0x4d3558)] as const;
const paint = new THREE.Color();

/** The corners of a thin strip of cloth, as `LoftOptions.angles`. */
const FLAT = [1.3, Math.PI - 1.3, Math.PI + 1.3, Math.PI * 2 - 1.3];

/**
 * A panel of a skirt that hangs from the waist, `around` from straight ahead, in radians to her right.
 * It flares out as it goes down to `hem`.
 */
function createPanel(around: number, width: number, hem: number, flare: number) {
    const out = new THREE.Vector3(Math.cos(around), 0, Math.sin(around));
    const at = (part: number, reach: number) => {
        const { x, z } = out.clone().multiplyScalar(reach);
        // Hips are wider than they are deep.
        return [x * 0.82, 0.13 + (hem - 0.13) * part, z] as const;
    };
    return createLoft(
        [
            { at: at(0, 0.14), size: [0.05, width * 0.42] },
            { at: at(0.3, 0.215), size: [0.055, width * 0.62] },
            { at: at(0.65, 0.23 + flare * 0.5), size: [0.05, width * 0.85] },
            { at: at(1, 0.24 + flare), size: [0.045, width] },
        ],
        { up: [out.x, 0.2, out.z], angles: FLAT, start: 0, end: 0 },
    );
}

function createLook(cloth: THREE.Color): PersonLook {
    const clothDark = cloth.clone().multiplyScalar(0.55);
    /** Cloth with a trim along the hem, and its lining on the side that looks at her. */
    const paintSkirt =
        (hem: number): Paint =>
        (corner, normal, middle) => {
            const isInside = normal.x * middle.x + normal.z * middle.z < 0;
            paint.copy(isInside ? LINING : cloth);
            const low = ramp(corner.y, 0.05, hem);
            if (!isInside) paint.lerp(clothDark, low * 0.55);
            return paint.multiplyScalar(
                (isInside ? 0.6 : 1) * (1 - 0.25 * ramp(corner.y, 0, 0.12)),
            );
        };
    const trim = (around: number, width: number, hem: number, flare: number) => {
        const [x, z] = [Math.cos(around), Math.sin(around)];
        const reach = 0.247 + flare;
        return paintShape(
            createLoft(
                [
                    { at: [x * reach * 0.82, hem + 0.05, z * reach], size: [0.07, width * 1.0] },
                    { at: [x * reach * 0.83, hem, z * reach * 1.01], size: [0.07, width * 1.03] },
                ],
                { up: [x, 0.2, z], angles: FLAT, start: 0, end: 0 },
            ),
            paintPlain(BRASS),
        );
    };
    const panels = (
        list: readonly (readonly [around: number, width: number, hem: number, flare: number])[],
    ) => list.flatMap((one) => [paintShape(createPanel(...one), paintSkirt(one[2])), trim(...one)]);
    const side = (sign: number) =>
        panels([
            [sign * 0.62, 0.115, -0.38, 0.05],
            [sign * 1.2, 0.13, -0.44, 0.07],
            [sign * 1.8, 0.13, -0.5, 0.08],
        ]);

    // Striped, one ring of the leg after the other.
    const paintStocking =
        (offset: number): Paint =>
        (_corner, normal, middle) => {
            const stripe = STRIPES[(Math.floor((offset - middle.y) / 0.085) & 1) as 0 | 1];
            return paint.copy(stripe).multiplyScalar(1 - 0.25 * ramp(normal.y, 0, -0.8));
        };
    const boot = [
        // Laced, up to the middle of the shin, with a cuff that is turned over.
        createUpright(
            [
                [-0.17, -0.004, 0.066, 0.078, 0.066],
                [-0.22, -0.004, 0.068, 0.08, 0.068],
                [-0.225, 0, 0.055, 0.064, 0.056],
                [-0.36, 0.002, 0.05, 0.054, 0.05],
                [-0.43, 0.005, 0.056, 0.058, 0.052],
                [-0.47, 0.005, 0.055, 0.058, 0.05],
            ],
            7,
            { start: 0, end: 0 },
        ),
        // The foot, with a square toe, on a sole with a heel.
        createLoft(
            [
                { at: [-0.055, -0.44, 0], size: [0.03, 0.045] },
                { at: [0.04, -0.43, 0], size: [0.045, 0.054] },
                { at: [0.12, -0.452, 0], size: [0.03, 0.06] },
                { at: [0.175, -0.462, 0], size: [0.018, 0.045] },
            ],
            { up: [0, 1, 0], sides: 6, start: 0.01, end: 0.012 },
        ),
    ];
    const sole = mergeShapes([
        createLoft(
            [
                { at: [0.05, -0.485, 0], size: [0.018, 0.058] },
                { at: [0.19, -0.485, 0], size: [0.018, 0.05] },
            ],
            { up: [0, 1, 0], sides: 4, angles: [0.8, 2.34, 3.94, 5.48], start: 0, end: 0 },
        ),
        createLoft(
            [
                { at: [-0.08, -0.478, 0], size: [0.03, 0.055] },
                { at: [0.0, -0.478, 0], size: [0.03, 0.055] },
            ],
            { up: [0, 1, 0], angles: [0.8, 2.34, 3.94, 5.48], start: 0, end: 0 },
        ),
    ]);

    // A cape over her shoulders, open at the front, and a collar that stands up at the back.
    const cape = createUpright(
        [
            [0.4, -0.02, 0.17, 0.2, 0.3],
            [0.46, -0.015, 0.15, 0.175, 0.275],
            [0.53, -0.01, 0.115, 0.135, 0.215],
            [0.575, 0, 0.075, 0.09, 0.11],
        ],
        11,
        { start: 0, end: 0 },
    );
    const capeEdge = createUpright(
        [
            [0.385, -0.02, 0.173, 0.204, 0.305],
            [0.41, -0.02, 0.17, 0.2, 0.3],
        ],
        11,
        { start: 0, end: 0 },
    );
    const collar = [-0.95, -0.32, 0.32, 0.95].map((turn) => {
        const [x, z] = [-Math.cos(turn), Math.sin(turn)];
        return createLoft(
            [
                { at: [x * 0.075, 0.55, z * 0.08], size: [0.05, 0.035] },
                { at: [x * 0.115, 0.64, z * 0.125], size: [0.05, 0.055] },
                { at: [x * 0.155, 0.7, z * 0.17], size: [0.03, 0.035] },
            ],
            { up: [x, 0.3, z], angles: FLAT, start: 0, end: 0.015 },
        );
    });
    const clasp = createLoft(
        [
            { at: [0.105, 0.5, 0], size: [0.032, 0.032] },
            { at: [0.135, 0.5, 0], size: [0.026, 0.026] },
        ],
        { sides: 6, start: 0, end: 0.012 },
    );

    // Sleeves that open wide at the wrist, for hands that say a lot.
    const sleeve = createUpright(
        [
            [-0.15, 0, 0.05, 0.05, 0.05],
            [-0.02, 0, 0.062, 0.062, 0.06],
            [0.07, 0, 0.09, 0.085, 0.08],
            [0.115, 0, 0.118, 0.11, 0.1],
        ],
        8,
        { start: 0 },
    );
    const sleeveEnd = createUpright(
        [
            [0.108, 0, 0.12, 0.112, 0.102],
            [0.13, 0, 0.122, 0.114, 0.104],
        ],
        8,
        { start: 0 },
    );
    // What one sees of its lining, looking in from the hand.
    const sleeveInside = createUpright(
        [
            [0.126, 0, 0.114, 0.106, 0.096],
            [0.128, 0, 0.114, 0.106, 0.096],
        ],
        8,
        { end: -0.05 },
    );

    // A belt with a holster for her deck, and a buckle.
    const belt = createUpright(
        [
            [0.13, 0, 0.128, 0.122, 0.152],
            [0.185, 0, 0.122, 0.116, 0.147],
        ],
        10,
        { start: 0, end: 0 },
    );
    const buckle = createLoft(
        [
            { at: [0.115, 0.158, 0], size: [0.036, 0.04] },
            { at: [0.14, 0.158, 0], size: [0.036, 0.04] },
        ],
        { angles: [0.8, 2.34, 3.94, 5.48], start: 0, end: 0 },
    );
    const holster = placeShape(
        createLoft(
            [
                { at: [0, -0.085, 0], size: [0.05, 0.032] },
                { at: [0, 0.05, 0], size: [0.058, 0.036] },
            ],
            { up: [1, 0, 0], angles: [0.8, 2.34, 3.94, 5.48], start: 0, end: 0 },
        ),
        [0.03, 0.07, 0.205],
        [-0.12, 0, 0.1],
    );
    const flap = placeShape(
        createLoft(
            [
                { at: [0, 0.02, 0], size: [0.062, 0.041] },
                { at: [0, 0.062, 0], size: [0.062, 0.041] },
            ],
            { up: [1, 0, 0], angles: [0.8, 2.34, 3.94, 5.48], start: 0, end: 0 },
        ),
        [0.03, 0.07, 0.205],
        [-0.12, 0, 0.1],
    );

    // Copper hair: a cap with a parting, a fringe to one side, and two locks in front of her ears.
    const paintHair: Paint = (corner, normal) =>
        paint
            .copy(COPPER_DARK)
            .lerp(COPPER, ramp(normal.y, -0.7, 0.5))
            .multiplyScalar(1 - 0.25 * ramp(corner.y, -0.05, -0.2));
    const cap = createUpright(
        [
            [-0.15, -0.1, 0.03, 0.08, 0.115],
            [-0.05, -0.065, 0.06, 0.13, 0.165],
            [0.05, -0.035, 0.18, 0.16, 0.178],
            [0.12, -0.03, 0.165, 0.155, 0.16],
            [0.18, -0.03, 0.1, 0.11, 0.11],
        ],
        10,
        { start: 0.01, end: 0.03 },
    );
    const lock = (
        points: readonly (readonly [number, number, number])[],
        width: number,
        up: readonly [number, number, number],
    ) =>
        createLoft(
            points.map((at, index) => ({
                at,
                size: [width * 0.5, width * (index === 1 ? 1.1 : 0.85)] as const,
            })),
            { up, sides: 5, start: 0.01, end: width * 2 },
        );
    const fringe = [
        lock(
            [
                [0.09, 0.14, 0.05],
                [0.158, 0.085, 0.01],
                [0.15, 0.05, -0.065],
            ],
            0.045,
            [1, 0.3, 0],
        ),
        lock(
            [
                [0.08, 0.14, 0.07],
                [0.14, 0.08, 0.09],
                [0.115, 0.02, 0.125],
            ],
            0.04,
            [1, 0.3, 0.4],
        ),
    ];
    const sideLocks = [-1, 1].map((sign) =>
        lock(
            [
                [0.055, 0.08, sign * 0.14],
                [0.075, -0.06, sign * 0.155],
                [0.085, -0.2, sign * 0.15],
            ],
            0.04,
            [0.4, 0, sign],
        ),
    );
    // It hangs down her back in heavy locks that end in a flick.
    const locks = (
        [
            [0, 0.5],
            [-0.075, 0.46],
            [0.075, 0.46],
            [-0.14, 0.36],
            [0.14, 0.36],
        ] as const
    ).map(([z, length]) =>
        createLoft(
            [
                { at: [0.02, 0.03, z * 0.9], size: [0.04, 0.06] },
                { at: [-0.09, -0.12, z * 1.1], size: [0.05, 0.072] },
                { at: [-0.115, -length * 0.65, z * 1.25], size: [0.045, 0.06] },
                { at: [-0.15, -length, z * 1.35], size: [0.03, 0.035] },
            ],
            { up: [-1, 0.3, 0], sides: 5, start: 0.02, end: 0.09 },
        ),
    );

    const coat = paintPlain(cloth);
    return {
        build: { size: 1.06, shoulders: 1, hips: 1, belly: 1 },
        skin: color(0xcfa283),
        paint: {
            hips: paintPlain(clothDark),
            chest: (corner, normal, middle) => {
                if (middle.y > 0.55)
                    return paint.copy(BLOUSE).multiplyScalar(1 - 0.5 * ramp(corner.y, 0.58, 0.68));
                // A dark bodice, laced over a pale blouse.
                const isOpen = normal.x > 0.75 && Math.abs(middle.z) < 0.07 && middle.y > 0.3;
                paint.copy(isOpen ? BLOUSE : INK);
                return paint.multiplyScalar(1 - 0.3 * ramp(Math.abs(normal.z), 0.5, 0.9));
            },
            upperArm: coat,
            thigh: paintStocking(0),
            shin: paintStocking(0.43),
        },
        add: {
            hips: [
                paintShape(belt, paintPlain(LEATHER)),
                paintShape(buckle, paintPlain(BRASS)),
                paintShape(holster, paintPlain(LEATHER)),
                paintShape(flap, paintPlain(LINING)),
            ],
            chest: [
                paintShape(cape, (corner, normal) =>
                    paint
                        .copy(cloth)
                        .lerp(clothDark, ramp(corner.y, 0.5, 0.4) * 0.4)
                        .multiplyScalar(1 - 0.5 * ramp(normal.y, -0.2, -0.9)),
                ),
                paintShape(capeEdge, paintPlain(BRASS)),
                ...collar.map((one) =>
                    paintShape(one, (_corner, normal, middle) =>
                        paint.copy(normal.x * middle.x + normal.z * middle.z < 0 ? LINING : cloth),
                    ),
                ),
                paintShape(clasp, paintPlain(BRASS)),
            ],
            head: [
                paintShape(cap, paintHair, 0.07),
                ...[...fringe, ...sideLocks].map((one) => paintShape(one, paintHair, 0.07)),
            ],
            hair: [
                paintShape(
                    mergeShapes(locks),
                    (corner, normal) =>
                        paint
                            .copy(COPPER_DARK)
                            .lerp(COPPER, ramp(normal.y - normal.x * 0.7, -0.5, 0.7))
                            .multiplyScalar(1 - 0.3 * ramp(corner.y, -0.05, 0.05)),
                    0.08,
                ),
            ],
            lowerArm: [
                paintShape(sleeve, (corner, normal) =>
                    paint
                        .copy(cloth)
                        .lerp(clothDark, ramp(corner.y, 0, 0.12) * 0.5)
                        .multiplyScalar(1 - 0.2 * ramp(normal.y, 0, -0.9)),
                ),
                paintShape(sleeveEnd, paintPlain(BRASS)),
                paintShape(sleeveInside, () => paint.copy(LINING).multiplyScalar(0.6)),
            ],
            shin: [
                ...boot.map((one) =>
                    paintShape(one, (_corner, normal, middle) =>
                        paint
                            .copy(LEATHER)
                            .multiplyScalar((middle.y > -0.226 ? 1.5 : 1.1) + 0.25 * normal.y),
                    ),
                ),
                paintShape(sole, () => paint.copy(LEATHER).multiplyScalar(0.55)),
            ],
            skirtLeft: side(-1),
            skirtRight: side(1),
            // Long tails, cut in points.
            skirtBack: panels([
                [2.4, 0.13, -0.62, 0.09],
                [Math.PI, 0.12, -0.54, 0.09],
                [-2.4, 0.13, -0.62, 0.09],
            ]),
        },
    };
}

const looks = new Map<number, PersonLook>();
function getLook(hex: number): PersonLook {
    const look = looks.get(hex) ?? createLook(mute(hex, 0.36, 0.5));
    looks.set(hex, look);
    return look;
}

/** The glow of a dead screen that still has something to say, one for each card. */
const SCREENS = [0x7fd8e8, 0xe8c070, 0xc890f0] as const;
const GLASS = color(0x141824);

/** A card cut from the glass of a dead screen, with a sign on both sides. It stands along y. */
function createCard(hex: number): THREE.BufferGeometry {
    const light = color(hex);
    const plate = (tall: number, wide: number, thick: number, sides = [0.8, 2.34, 3.94, 5.48]) =>
        createLoft(
            [
                { at: [-thick, 0, 0], size: [tall, wide] },
                { at: [thick, 0, 0], size: [tall, wide] },
            ],
            { angles: sides, start: 0, end: 0 },
        );
    return mergeShapes([
        paintShape(plate(0.135, 0.083, 0.004), () => paint.copy(light), 0),
        paintShape(plate(0.12, 0.069, 0.006), () => paint.copy(GLASS), 0),
        // A diamond, as on the cards that she throws.
        paintShape(
            plate(0.05, 0.03, 0.008, [0, Math.PI / 2, Math.PI, Math.PI * 1.5]),
            () => paint.copy(light).multiplyScalar(1.3),
            0,
        ),
    ]);
}

const ease = (part: number) => part * part * (3 - 2 * part);
const mixInto = (hand: THREE.Vector3, x: number, y: number, z: number, part: number) =>
    hand.lerp(new THREE.Vector3(x, y, z), part);

/** The Hexdealer: a person whose left hand holds cards that float, and whose right hand deals them. */
export const createWitch: CreateShape = (model, _radius, createMaterial) => {
    const painted = createMaterial(0xffffff);
    painted.vertexColors = true;
    const screens = new THREE.MeshBasicNodeMaterial({ vertexColors: true });

    const hand = new THREE.Group();
    const cards = SCREENS.map((hex) => {
        const card = new THREE.Mesh(createCard(hex), screens);
        card.userData['castsShadow'] = false;
        hand.add(card);
        return card;
    });
    let dealt = -1;
    let lastProgress = 1;
    /** How far a card that was dealt has grown back. */
    let back = 1;

    const gesture = (now: Gesture) => {
        const { clock, step, pose, pace, left, right } = now;
        // Her left palm is up in front of her, under her cards.
        const hover = Math.sin(clock * 1.7) * 0.012;
        left.set(0.27 - pace * 0.03, 0.27 + hover * 0.4, -0.2);
        const isRolling = pose?.name === 'roll' && pose.progress > 0;
        const { name, progress } = pose ?? { name: undefined, progress: 1 };
        if (name === 'deal' || name === 'flourish') {
            if (progress < lastProgress) dealt = (dealt + 1) % cards.length;
            lastProgress = progress;
            const drawn = progress < 0 ? ease(Math.min(1, (1 + progress) * 1.5)) : 1;
            const out = progress < 0 ? 0 : ease(Math.min(1, progress / 0.18));
            const settle = progress < 0 ? 0 : ease(Math.max(0, (progress - 0.45) / 0.55));
            const part = drawn * (1 - settle);
            if (name === 'deal') {
                // To the cards, and then a flick of the wrist straight ahead.
                mixInto(right, 0.26 + 0.3 * out, 0.36 + 0.12 * out, -0.12 + 0.24 * out, part);
                now.turn += (0.35 - 0.75 * out) * part;
            } else {
                // A wide sweep from her left to her right, cards and all.
                const sweep = -1 + 2 * out;
                mixInto(
                    right,
                    0.42 - 0.12 * Math.abs(sweep),
                    0.42 + 0.06 * out,
                    sweep * 0.42,
                    part,
                );
                mixInto(left, 0.12, 0.3, -0.34, part * out);
                now.turn -= sweep * 0.5 * part;
            }
            back = progress < 0 ? 1 : Math.max(0.001, settle);
        } else {
            lastProgress = 1;
            back = Math.min(1, back + step * 4);
        }
        hand.position.set(left.x + 0.05, left.y + 0.2 + hover, left.z);
        hand.scale.setScalar(isRolling ? 0.001 : 1);
        cards.forEach((card, index) => {
            const spot = index - 1;
            card.position.set(-0.012 * spot, -0.02 * Math.abs(spot), spot * 0.095);
            card.position.y += Math.sin(clock * 1.7 + index * 1.1) * 0.012;
            card.rotation.set(
                spot * 0.32,
                -spot * 0.25 + Math.sin(clock * 0.9 + index) * 0.12,
                0.3,
            );
            card.scale.setScalar(index === dealt ? back : 1);
        });
    };

    const { body, chest, sway, anchors } = createPerson(getLook(model.color), painted, { gesture });
    chest.add(hand);
    return { body, materials: [painted], sway, anchors };
};
