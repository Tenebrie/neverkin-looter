import * as THREE from 'three/webgpu';
import type { CreateShape } from './actorModels.ts';
import type { Paint } from './loftShapes.ts';
import {
    createKnob,
    createLoft,
    createUpright,
    mergeShapes,
    paintShape,
    placeShape,
    ramp,
} from './loftShapes.ts';
import type { Gesture } from './personModel.ts';
import { createPerson } from './personModel.ts';
import { getGarment } from './garments/allGarments.ts';
import type { PersonBuild } from './personBuild.ts';
import type { Cover, PersonLook } from './personShapes.ts';
import { createBeard, createBun, createHairCap, paintHair } from './townspeople/headShapes.ts';

/** Muted colours: the light around her brings the rest, see docs/artDirection.md. */
const color = (hex: number) => new THREE.Color(hex);
const PLUM = 0x4b3a5c;
const BRASS = 0x94743f;
const BLOUSE = color(0xb9ab96);
const SHORTS = color(0x2b2134);
const COPPER = color(0x96502f);
const COPPER_DARK = color(0x5a2c1d);
const STRIPES = [color(0xb8ab98), color(0x43324d)] as const;
const paint = new THREE.Color();

type Hair = PersonLook['hair'];

const HER_BUILD = { size: 1.06, shoulders: 1, waist: 1, hips: 1, belly: 1 };
const HIS_BUILD = { size: 1.12, shoulders: 1.17, waist: 1.1, hips: 0.92, belly: 0.98 };
const THEIR_BUILD = { size: 1.03, shoulders: 1.06, waist: 1.04, hips: 0.96, belly: 1 };

/** Long copper hair with a parting. */
function createHerHair(): Hair {
    // Copper hair: a cap with a parting, a fringe to one side, and two locks in front of her ears.
    const paintLong: Paint = (corner, normal) =>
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

    return {
        head: [cap, ...fringe, ...sideLocks].map((one) => paintShape(one, paintLong, 0.07)),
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
    };
}

/** Short at the sides, swept over to one, with a beard and a small knot at the back. */
function createHisHair(): Hair {
    const sweep = [0, 1, 2].map((index) =>
        createLoft(
            [
                { at: [0.02, 0.16, 0.08 - index * 0.05], size: [0.035, 0.05] },
                { at: [0.112, 0.15, 0.04 - index * 0.055], size: [0.04, 0.055] },
                { at: [0.162, 0.088, -0.02 - index * 0.045], size: [0.02, 0.028] },
            ],
            { up: [0.6, 1, 0], sides: 5, start: 0.02, end: 0.05 },
        ),
    );
    return {
        head: [
            createHairCap(COPPER, { low: -0.1 }),
            createBun(COPPER, [-0.165, 0.06, 0], 0.05),
            createBeard(COPPER_DARK, 0.015),
            ...sweep.map((one) => paintShape(one, paintHair(COPPER), 0.07)),
        ],
    };
}

/** One curl, a facet or two of a cloud: where it is, and how large. */
const createCurl = (at: readonly [number, number, number], radius: number, index: number) =>
    placeShape(
        createKnob([0, 0, 0], radius, radius * 0.9),
        at,
        [Math.sin(index * 1.3) * 0.5, index * 0.7, Math.sin(index * 2.1) * 0.5],
        [1, 0.66, 1],
    );

/** A cloud of curls that a hat can barely hold down, and a brass moon at each ear. */
function createTheirHair(): Hair {
    const paintCurls: Paint = (corner, normal) =>
        paint
            .copy(COPPER_DARK)
            .lerp(COPPER, ramp(normal.y, -0.8, 0.5))
            .multiplyScalar(1 - 0.25 * ramp(corner.y, 0, -0.2));
    const cloud = createUpright(
        [
            [-0.17, -0.12, 0.03, 0.1, 0.15],
            [-0.1, -0.09, 0.06, 0.16, 0.215],
            [0, -0.07, 0.07, 0.18, 0.225],
            [0.07, -0.04, 0.16, 0.18, 0.2],
            [0.13, -0.035, 0.165, 0.16, 0.165],
            [0.18, -0.035, 0.1, 0.11, 0.11],
        ],
        11,
        { start: 0.02, end: 0.02 },
    );
    /** In rows around the back of the head, from one temple to the other. */
    const createRow = (
        count: number,
        { y, out, radius, reach }: { y: number; out: number; radius: number; reach: number },
    ) =>
        Array.from({ length: count }, (_, index) => {
            const around = Math.PI + ((index + 0.5) / count - 0.5) * 2 * reach;
            const wobble = Math.sin(index * 2.4 + y * 30);
            return createCurl(
                [-0.06 + Math.cos(around) * out * 0.85, y + wobble * 0.018, Math.sin(around) * out],
                radius * (1 + wobble * 0.15),
                index,
            );
        });
    const fringe = [
        createCurl([0.12, 0.105, 0.07], 0.045, 1),
        createCurl([0.135, 0.1, 0.0], 0.04, 4),
        createCurl([0.115, 0.11, -0.07], 0.047, 2),
    ];
    const moons = [-1, 1].map((side) => {
        const points = Array.from({ length: 6 }, (_, index) => {
            const angle = Math.PI * (0.85 + (index / 5) * 1.3);
            return {
                at: [Math.cos(angle) * 0.035, Math.sin(angle) * 0.035, 0] as const,
                size: [0.005, 0.003 + 0.013 * Math.sin((index / 5) * Math.PI)] as const,
            };
        });
        return paintShape(
            createLoft(points, { up: [0, 0, 1], sides: 4, start: 0.004, end: 0.004 }),
            () => paint.setHex(BRASS).multiplyScalar(1.25),
            0,
        ).translate(0.05, -0.1, side * 0.165);
    });
    return {
        head: [
            ...[
                cloud,
                // On top, inside of where a hat would be, and below its brim.
                ...createRow(5, { y: 0.165, out: 0.06, radius: 0.05, reach: Math.PI }),
                ...createRow(9, { y: 0.128, out: 0.11, radius: 0.043, reach: Math.PI }),
                ...createRow(9, { y: -0.01, out: 0.225, radius: 0.066, reach: 1.8 }),
                ...createRow(8, { y: -0.095, out: 0.235, radius: 0.07, reach: 1.7 }),
                ...fringe,
            ].map((one) => paintShape(one, paintCurls, 0.09)),
            ...moons,
        ],
        // The lowest ones bounce.
        hair: createRow(7, { y: -0.175, out: 0.19, radius: 0.064, reach: 1.45 }).map((one) =>
            paintShape(one.translate(0.1, 0, 0), paintCurls, 0.09),
        ),
    };
}

/** Striped stockings, and the clothes that a witch comes in. */
function createLook(build: PersonBuild, hair: Hair): PersonLook {
    // Striped, one ring of the leg after the other.
    const paintStocking =
        (offset: number): Cover =>
        (_corner, normal, middle) => {
            const stripe = STRIPES[(Math.floor((offset - middle.y) / 0.085) & 1) as 0 | 1];
            return paint.copy(stripe).multiplyScalar(1 - 0.25 * ramp(normal.y, 0, -0.8));
        };
    const stocking = paintStocking(0);
    return {
        build,
        skin: color(0xc89a7a),
        under: {
            // Shorts, and a blouse with sleeves down to the wrist.
            hips: () => paint.copy(SHORTS),
            chest: (_corner, _normal, middle) => (middle.y < 0.55 ? paint.copy(BLOUSE) : undefined),
            upperArm: () => paint.copy(BLOUSE),
            lowerArm: (_corner, _normal, middle) =>
                middle.y < 0.1 ? paint.copy(BLOUSE) : undefined,
            thigh: (corner, normal, middle) =>
                middle.y > -0.13 ? paint.copy(SHORTS) : stocking(corner, normal, middle),
            shin: paintStocking(0.43),
        },
        hair,
        clothes: [
            getGarment('capedBodice', PLUM, BRASS),
            getGarment('splitSkirt', PLUM, BRASS),
            getGarment('lacedBoots', 0x3a2b23, 0x5a4435),
            getGarment('deckBelt', 0x33261f, 0x74434f),
        ],
    };
}

/** Built when the first one appears, and shared by all of them. */
const share = (create: () => PersonLook) => {
    let look: PersonLook | undefined;
    return () => (look ??= create());
};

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
const createWitchOf =
    (getLook: () => PersonLook): CreateShape =>
    (_model, _radius, createMaterial) => {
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
        const palm = new THREE.Vector3();
        let dealt = -1;
        let lastProgress = 1;
        /** How far a card that was dealt has grown back. */
        let back = 1;

        const gesture = (now: Gesture) => {
            const { clock, step, pose, pace, left, right } = now;
            // Her left palm is up in front of her, under her cards.
            const hover = Math.sin(clock * 1.7) * 0.012;
            // Unless that hand is busy with a weapon, and then they float there by themselves.
            palm.set(0.27 - pace * 0.03, 0.27 + hover * 0.4, -0.2);
            left.lerp(palm, now.weapons.left ? 1 - (now.weapons.both || 1) : 1);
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
            const under = now.weapons.left ? palm : left;
            hand.position.set(under.x + 0.05, under.y + 0.2 + hover, under.z);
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

        const { body, chest, sway, wear, hold, anchors } = createPerson(getLook(), painted, {
            gesture,
        });
        chest.add(hand);
        return { body, materials: [painted], sway, wear, hold, anchors };
    };

export const createWitch = createWitchOf(share(() => createLook(HER_BUILD, createHerHair())));
export const createWitchMan = createWitchOf(share(() => createLook(HIS_BUILD, createHisHair())));
export const createWitchEnby = createWitchOf(
    share(() => createLook(THEIR_BUILD, createTheirHair())),
);
