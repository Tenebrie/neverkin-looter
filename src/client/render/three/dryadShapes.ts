import * as THREE from 'three/webgpu';
import type { Paint } from './loftShapes.ts';
import { createLoft, mergeShapes, paintShape, placeShape, ramp } from './loftShapes.ts';

type Three = readonly [number, number, number];

/** Muted colours: the light around her brings the rest, see docs/artDirection.md. */
const CREAM = 0xdccaa6;
const WHITE = 0xebe3d3;
const HOOF = 0x2a2320;
const BARK = 0x5c4532;
const SKIN = 0xb88f70;
const TIP = 0xc8f08c;
/** Fawn spots on her back, as seen from the deer: along it, and to which side. */
const SPOTS = [
    [-0.12, 1],
    [-0.34, -1],
    [-0.52, 1],
    [-0.2, -1],
    [-0.72, -1],
    [-0.76, 1],
    [-0.02, -1],
] as const;

/** Along the deer, and to the side. */
interface Spot {
    x: number;
    z: number;
}

/** Where her parts are, as `dryadModel.ts` puts them. */
export interface DryadFrame<Leg extends Spot = Spot> {
    /** Her colour, for her leaves. */
    leaf: number;
    /** Where each leg is fixed to the deer, along it and to the side. */
    legs: readonly Leg[];
    /** Where her upper body joins the deer. */
    waist: THREE.Vector3;
    /** The length of an upper or a lower arm. */
    limb: number;
}

/** Every rigid part of her, each in the space of the group that moves it, painted. */
export interface DryadShapes<Leg extends Spot = Spot> {
    deer: THREE.BufferGeometry;
    /** It grows from its root along y. */
    tail: THREE.BufferGeometry;
    /** As given, with the shapes of each leg. */
    legs: readonly (Leg & { thighShape: THREE.BufferGeometry; shinShape: THREE.BufferGeometry })[];
    waist: THREE.BufferGeometry;
    chest: THREE.BufferGeometry;
    head: THREE.BufferGeometry;
    hair: THREE.BufferGeometry;
    spear: THREE.BufferGeometry;
    /** Along y, centred, from the shoulder or the elbow at -y. */
    upperArm: THREE.BufferGeometry;
    lowerArm: THREE.BufferGeometry;
}

const color = (hex: number) => new THREE.Color(hex);
const [cream, white, hoof, bark, skin, tip] = [
    color(CREAM),
    color(WHITE),
    color(HOOF),
    color(BARK),
    color(SKIN),
    color(TIP),
] as const;
/** A warm fawn, a little less saturated than a cartoon deer's, so it stays brown at night. */
const fur = mute(0xa8683a, 0.85, 1);
const furDark = mute(0xa8683a, 0.8, 0.62);
/** Reused by every painter, which hands it back before the next call. */
const paint = new THREE.Color();

/** A colour, less saturated and darker, in the way the eye sees it. */
function mute(hex: number, saturation: number, lightness: number): THREE.Color {
    const hsl = { h: 0, s: 0, l: 0 };
    color(hex).getHSL(hsl, THREE.SRGBColorSpace);
    return new THREE.Color().setHSL(
        hsl.h,
        hsl.s * saturation,
        hsl.l * lightness,
        THREE.SRGBColorSpace,
    );
}

/** Rings along y, each with its middle at `x` and reaching forward, back and to the sides. */
function createUpright(
    rings: readonly (readonly [y: number, x: number, front: number, back: number, side: number])[],
    sides: number,
    ends: { start?: number; end?: number } = {},
    z = 0,
): THREE.BufferGeometry {
    return createLoft(
        rings.map(([y, x, front, back, side]) => ({
            at: [x, y, z],
            size: [front, side],
            below: back,
        })),
        { up: [1, 0, 0], sides, ...ends },
    );
}

/** A flat, pointed blade, such as a leaf: from `from` towards `to`, widest a third along. */
function createBlade(from: Three, to: Three, width: number, flat: Three): THREE.BufferGeometry {
    const [start, end] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const length = start.distanceTo(end);
    const at = (part: number): Three => start.clone().lerp(end, part).toArray();
    return createLoft(
        [
            { at: at(0), size: [width * 0.12, width * 0.35] },
            { at: at(0.35), size: [width * 0.2, width] },
        ],
        { up: flat, sides: 4, start: 0, end: length * 0.65 },
    );
}

/**
 * Briar's shapes, built once for each colour, since building them takes a while. Each body gets
 * copies, so it can let go of them as it likes.
 */
const built = new Map<number, DryadShapes<Spot>>();
export function getDryadShapes<Leg extends Spot>(frame: DryadFrame<Leg>): DryadShapes<Leg> {
    const shapes =
        (built.get(frame.leaf) as DryadShapes<Leg> | undefined) ?? createDryadShapes(frame);
    built.set(frame.leaf, shapes);
    return shapes;
}

function createDryadShapes<Leg extends Spot>({
    leaf: leafColor,
    legs,
    waist,
    limb,
}: DryadFrame<Leg>): DryadShapes<Leg> {
    const leaf = mute(leafColor, 0.6, 0.8);
    const leafDark = mute(leafColor, 0.6, 0.55);
    const top = new THREE.Vector3(waist.x, 1.34, 0);

    // The deer, in one loft whose rings make its masses: from above, a rounded haunch, a waist
    // where the belly tucks up, the ribcage widest, and narrower shoulders; from the side, a deep
    // chest and a haunch as high as the withers. Along x, with the top, the bottom and the width
    // of each ring. Few rings and sides, so that the faces catch the light as planes, and a ridge
    // along the spine.
    const around = [0, 50, 100, 155, 205, 260, 310].map((degrees) => (degrees * Math.PI) / 180);
    const body = createLoft(
        (
            [
                [-0.97, 1.26, 1, 0.13],
                [-0.87, 1.345, 0.87, 0.215],
                [-0.74, 1.36, 0.84, 0.25],
                [-0.6, 1.345, 0.87, 0.22],
                [-0.48, 1.325, 0.89, 0.195],
                [-0.32, 1.315, 0.81, 0.235],
                [-0.16, 1.32, 0.765, 0.26],
                [-0.02, 1.34, 0.745, 0.245],
                [0.1, 1.35, 0.745, 0.215],
                [0.2, 1.28, 0.79, 0.17],
            ] as const
        ).map(([x, high, low, side]) => {
            const middle = low + (high - low) * 0.6;
            const reach = (high - middle) / 1.15;
            return { at: [x, middle, 0], size: [reach, side], below: middle - low };
        }),
        { angles: around, pinch: 0.25, ridge: 0.15, start: 0.035, end: 0.07 },
    );
    // Shoulder blades, slanting down and forward from the withers.
    const blades = [-1, 1].map((side) =>
        createLoft(
            [
                { at: [-0.04, 1.3, side * 0.2], size: [0.035, 0.07] },
                { at: [0.08, 1.12, side * 0.225], size: [0.04, 0.085] },
                { at: [0.17, 0.96, side * 0.2], size: [0.03, 0.06] },
            ],
            { up: [0, 0, side], sides: 4, start: 0.03, end: 0.04 },
        ),
    );
    const paintDeer: Paint = (corner, normal) => {
        // A darker stripe along the spine.
        const spine = ramp(normal.y, 0.45, 0.9) * ramp(Math.abs(corner.z), 0.13, 0);
        paint.copy(fur).lerp(furDark, spine * 0.85);
        // Cream underneath, and a white patch on the rump.
        const belly = ramp(normal.y, -0.15, -0.6) * ramp(corner.y, 1, 0.86);
        paint.lerp(cream, belly);
        const rump = ramp(normal.x, -0.5, -0.85) * ramp(corner.y, 1.26, 1.16);
        paint.lerp(white, rump * 0.6);
        const spot = Math.max(
            ...SPOTS.map(([x, side]) =>
                ramp(Math.hypot(corner.x - x, corner.z - side * 0.13), 0.1, 0.02),
            ),
        );
        paint.lerp(cream, spot * 0.3 * ramp(normal.y, 0, 0.5));
        // Shadow underneath, where the legs come out, and where her waist sinks into the deer.
        let shade = 1 - 0.3 * ramp(normal.y, -0.1, -0.9);
        for (const { x, z } of legs) {
            const near = ramp(Math.hypot(corner.x - x, corner.z - z), 0.24, 0.06);
            shade -= 0.3 * near * ramp(corner.y, 1.05, 0.85);
        }
        shade -= 0.4 * ramp(corner.distanceTo(top), 0.3, 0.12);
        return paint.multiplyScalar(Math.max(0.3, shade));
    };
    const deer = paintShape(mergeShapes([body, ...blades]), paintDeer);

    /**
     * A faceted ball where two parts bend against each other, so that they meet at every angle.
     * `back` is how far it reaches behind, as the point of a hock.
     */
    const createKnob = (at: Three, radius: number, back = radius, sides = 6) => {
        const [x, y, z] = at;
        // Long and tapered, so that it runs into both parts rather than sitting on them.
        const ring = (height: number, part: number) => ({
            at: [x, y + height, z] as const,
            size: [radius * part, radius * part] as const,
            below: back * part,
        });
        return createLoft([ring(-radius * 1.4, 0.8), ring(0, 1), ring(radius * 1.4, 0.8)], {
            up: [1, 0, 0],
            sides,
            start: radius * 0.6,
            end: radius * 0.6,
        });
    };

    // A tail long enough to see from above, brown above and white beneath.
    const tail = paintShape(
        createLoft(
            [
                { at: [0, 0, 0], size: [0.04, 0.055] },
                { at: [0, 0.1, 0], size: [0.045, 0.085] },
                { at: [0, 0.21, 0], size: [0.035, 0.07] },
            ],
            { up: [1, 0, 0], sides: 6, start: 0, end: 0.1 },
        ),
        (corner, normal) =>
            normal.x > 0
                ? paint.copy(furDark)
                : // White under the root, fading to fur towards the tip, so it isn't a pale spike.
                  paint.copy(fur).lerp(white, 0.75 * ramp(corner.y, 0.24, 0.04)),
    );

    // Legs that taper to a knee or a hock, slender cannons, and split hooves.
    const paintLeg =
        (side: number, isShin: boolean): Paint =>
        (corner, normal, middle) => {
            const inner = ramp(-normal.z * side, 0.2, 0.7);
            // The same fur as her flanks, darker down to the fetlock, and cream inside.
            paint.copy(fur);
            if (isShin) paint.lerp(furDark, ramp(corner.y, -0.1, -0.38) * 0.75);
            paint.lerp(cream, inner * (isShin ? 0.3 : 0.6));
            if (isShin && middle.y < -0.415) paint.copy(hoof).multiplyScalar(1 + normal.y * 0.4);
            // Under the deer.
            const under = isShin ? 0 : ramp(corner.y, -0.12, 0.05);
            // The tops of the knee and hock sit under the thigh, so they don't catch the light.
            // Nor do the tops of the thighs, which sit under the deer.
            const capped = isShin
                ? ramp(normal.y, 0.2, 0.7) * ramp(corner.y, -0.1, 0)
                : ramp(normal.y, 0.15, 0.6) * 1.2;
            return paint.multiplyScalar(1 - 0.3 * under - 0.35 * capped);
        };
    const shin = (side: number, isHind: boolean) =>
        paintShape(
            mergeShapes([
                // The knee, or the hock, which reaches further back.
                isHind ? createKnob([-0.01, 0, 0], 0.043, 0.056) : createKnob([0, 0, 0], 0.043),
                createUpright(
                    [
                        [0.02, 0, 0.04, 0.04, 0.035],
                        [-0.32, 0, 0.03, 0.03, 0.026],
                        [-0.375, 0.003, 0.04, 0.04, 0.035],
                        [-0.41, 0.012, 0.036, 0.034, 0.034],
                    ],
                    5,
                    { start: 0.02, end: 0 },
                ),
                ...[-1, 1].map((toe) =>
                    createLoft(
                        [
                            { at: [0.016, -0.4, toe * 0.018], size: [0.026, 0.02], below: 0.024 },
                            { at: [0.036, -0.51, toe * 0.023], size: [0.05, 0.025], below: 0.032 },
                        ],
                        { up: [1, 0, 0], sides: 5, start: 0, end: 0 },
                    ),
                ),
            ]),
            paintLeg(side, true),
        );
    // Wide where they join the deer, front to back, and quickly slim towards the knee or hock.
    const thigh = (isHind: boolean, side: number) =>
        paintShape(
            createUpright(
                isHind
                    ? [
                          [0.06, -0.02, 0.16, 0.18, 0.09],
                          [-0.13, -0.03, 0.1, 0.13, 0.068],
                          [-0.3, -0.02, 0.045, 0.06, 0.04],
                          [-0.455, -0.03, 0.036, 0.06, 0.036],
                      ]
                    : [
                          [0.05, 0, 0.12, 0.1, 0.085],
                          [-0.24, 0.005, 0.1, 0.08, 0.068],
                          [-0.36, 0.005, 0.046, 0.044, 0.04],
                          [-0.46, 0.005, 0.042, 0.04, 0.036],
                      ],
                6,
                { start: 0, end: 0.025 },
            ),
            paintLeg(side, false),
        );

    // Her waist grows out of the deer: fur below, skin above, with no seam between them.
    const waistShape = paintShape(
        createUpright(
            [
                [0.12, 0.01, 0.2, 0.18, 0.21],
                [0.24, 0.005, 0.16, 0.14, 0.18],
                [0.31, 0, 0.125, 0.115, 0.15],
                [0.36, 0, 0.12, 0.11, 0.145],
            ],
            8,
            { start: 0, end: 0 },
        ),
        (corner) =>
            paint
                .copy(fur)
                .lerp(skin, ramp(corner.y, 0.25, 0.31))
                .multiplyScalar(1 - 0.25 * ramp(corner.y, 0.24, 0.14)),
    );

    // A bare waist, a bodice of bark, bare shoulders with a hint of collarbones, and her neck.
    const chest = paintShape(
        createUpright(
            [
                [0.24, 0, 0.12, 0.115, 0.145],
                [0.35, 0, 0.12, 0.115, 0.15],
                [0.4, 0.005, 0.135, 0.12, 0.17],
                [0.45, 0.01, 0.15, 0.125, 0.185],
                [0.515, 0.005, 0.14, 0.125, 0.195],
                [0.525, 0, 0.12, 0.115, 0.185],
                [0.585, 0, 0.1, 0.105, 0.225],
                [0.605, 0, 0.108, 0.1, 0.2],
                [0.635, 0, 0.075, 0.09, 0.15],
                [0.665, 0, 0.055, 0.06, 0.065],
                [0.8, 0, 0.05, 0.055, 0.052],
            ],
            10,
            { start: 0, end: 0 },
        ),
        (corner, normal, middle) => {
            const isBark = middle.y > 0.4 && middle.y < 0.52;
            paint.copy(isBark ? bark : skin);
            let shade = 1;
            // Darker under the bodice, under her arms, and under her jaw.
            shade -= 0.12 * ramp(corner.y, 0.38, 0.34) * (isBark ? 0 : 1);
            shade -= 0.3 * ramp(Math.abs(normal.z), 0.5, 0.9) * ramp(corner.y, 0.4, 0.55);
            shade -= 0.4 * ramp(corner.y, 0.68, 0.78);
            return paint.multiplyScalar(shade);
        },
        0.05,
    );

    // Her face, with a nose, a brow and deer's ears, under a cap of leaves and twig antlers.
    const ears = [-1, 1].map((side) =>
        placeShape(
            createLoft(
                [
                    { at: [0, -0.11, 0], size: [0.012, 0.03] },
                    { at: [0, -0.02, 0], size: [0.016, 0.055] },
                    { at: [0, 0.06, 0], size: [0.012, 0.04] },
                ],
                { up: [1, 0, 0], sides: 4, start: 0, end: 0.06 },
            ),
            [-0.02, 0.06, side * 0.24],
            [side * 1.3, 0, 0.2],
        ),
    );
    const face = mergeShapes([
        createUpright(
            [
                [-0.165, 0.06, 0.035, 0.03, 0.035],
                [-0.14, 0.05, 0.06, 0.05, 0.06],
                [-0.09, 0.01, 0.12, 0.1, 0.1],
                [-0.02, 0, 0.15, 0.13, 0.135],
                [0.05, 0, 0.158, 0.145, 0.145],
                [0.12, -0.01, 0.12, 0.14, 0.13],
                [0.17, -0.02, 0.06, 0.08, 0.07],
            ],
            10,
            { start: 0.01, end: 0.02 },
        ),
        createLoft(
            [
                { at: [0.12, -0.045, 0], size: [0.03, 0.022] },
                { at: [0.15, -0.05, 0], size: [0.02, 0.017] },
            ],
            { up: [0, 1, 0], sides: 3, end: 0.025 },
        ),
    ]);
    const paintFace: Paint = (corner, normal) => {
        paint.copy(skin);
        const isEye =
            normal.x > 0.4 &&
            Math.abs(corner.y - 0.025) < 0.035 &&
            Math.abs(Math.abs(corner.z) - 0.065) < 0.04;
        let shade = 1 - 0.4 * ramp(normal.y, -0.2, -0.8);
        if (isEye) shade -= 0.2;
        return paint.multiplyScalar(shade);
    };
    const cap = createUpright(
        [
            [-0.14, -0.11, 0.04, 0.08, 0.12],
            [-0.05, -0.07, 0.07, 0.13, 0.165],
            [0.04, -0.035, 0.19, 0.165, 0.18],
            [0.12, -0.03, 0.165, 0.16, 0.165],
            [0.19, -0.03, 0.1, 0.11, 0.11],
        ],
        10,
        { start: 0.01, end: 0.035 },
    );
    const paintLeaves: Paint = (corner, normal) =>
        paint
            .copy(leafDark)
            .lerp(leaf, ramp(normal.y, -0.6, 0.6))
            // Darker than her hair, so her face and the antlers stand out under her light.
            .multiplyScalar(0.7 - 0.2 * ramp(corner.y, -0.02, -0.14));
    const antlers = [-1, 1].map((side) => {
        const branches = [
            [[0, 0, 0], [0.012, 0.2, 0], [0, 0.4, 0], 0.03],
            [[0.01, 0.15, 0], [0.08, 0.22, 0], [0.15, 0.27, 0], 0.018],
            [[0, 0.29, 0], [-0.05, 0.34, 0], [-0.09, 0.4, 0], 0.015],
        ] as const;
        const twigs = branches.flatMap(([from, through, to, thick]) => {
            const end = new THREE.Vector3(...to);
            const ahead = end
                .clone()
                .sub(new THREE.Vector3(...through))
                .normalize();
            const bud = end.clone().addScaledVector(ahead, 0.07);
            const twig = createLoft(
                [
                    { at: from, size: [thick, thick] },
                    { at: through, size: [thick * 0.8, thick * 0.8] },
                    { at: to, size: [thick * 0.55, thick * 0.55] },
                ],
                { up: [0, 0, 1], sides: 4, start: 0, end: 0.01 },
            );
            const leafy = createBlade(to, bud.toArray(), 0.03, [0, 0, 1]);
            return [
                paintShape(twig, (_corner, normal) =>
                    paint.copy(bark).multiplyScalar(0.85 + 0.25 * normal.y),
                ),
                paintShape(leafy, (_corner, normal) =>
                    paint.copy(tip).multiplyScalar(0.85 + 0.25 * normal.y),
                ),
            ];
        });
        return placeShape(mergeShapes(twigs), [-0.02, 0.16, side * 0.08], [side * 0.45, 0, 0.25]);
    });
    const head = mergeShapes([
        paintShape(face, paintFace),
        paintShape(cap, paintLeaves, 0.08),
        ...ears.map((ear) =>
            paintShape(ear, (_corner, normal) =>
                paint.copy(fur).lerp(cream, ramp(normal.x, 0.3, 0.8) * 0.6),
            ),
        ),
        ...antlers,
    ]);

    // Her hair: tapered locks, swept back from where it grows, and flicking up at the ends.
    const swept = new THREE.Vector3(-0.746, -0.666, 0);
    const curl = new THREE.Vector3(-0.08, 0.1, 0);
    const locks = (
        [
            [0, 0.62],
            [-0.09, 0.54],
            [0.09, 0.54],
            [-0.16, 0.42],
            [0.16, 0.42],
        ] as const
    ).map(([z, length]) => {
        const root = new THREE.Vector3(0.05, -0.01 + Math.abs(z) * 0.2, z);
        const along = (part: number) =>
            root
                .clone()
                .addScaledVector(swept, length * part)
                .addScaledVector(curl, part ** 3 * length)
                .add(new THREE.Vector3(0, 0, z * part * 0.6))
                .toArray();
        return createLoft(
            [
                { at: along(0), size: [0.035, 0.075] },
                { at: along(0.3), size: [0.04, 0.08] },
                { at: along(0.65), size: [0.03, 0.055] },
            ],
            { up: [-0.6, 0.8, 0], sides: 4, start: 0, end: length * 0.35 },
        );
    });
    const hair = paintShape(
        mergeShapes(locks),
        (corner, normal) =>
            paint
                .copy(leafDark)
                .lerp(leaf, ramp(normal.y, -0.5, 0.7))
                .lerp(tip, ramp(corner.x, -0.25, -0.5) * 0.25)
                .multiplyScalar(1 - 0.3 * ramp(corner.x, -0.05, 0.05)),
        0.08,
    );

    // A shaft of wood bound with leaves under a leaf-shaped point.
    const spear = mergeShapes([
        paintShape(
            createLoft(
                [
                    { at: [-1.06, 0, 0], size: [0.02, 0.02] },
                    { at: [-0.6, 0, 0], size: [0.026, 0.026] },
                    { at: [0.2, 0, 0], size: [0.03, 0.03] },
                    { at: [0.93, 0, 0], size: [0.027, 0.027] },
                    { at: [0.94, 0, 0], size: [0.04, 0.04] },
                    { at: [1.01, 0, 0], size: [0.038, 0.038] },
                    { at: [1.02, 0, 0], size: [0.026, 0.026] },
                    { at: [1.04, 0, 0], size: [0.022, 0.022] },
                ],
                { sides: 5, start: 0.02, end: 0 },
            ),
            (_corner, normal, middle) =>
                paint
                    .copy(middle.x > 0.935 && middle.x < 1.015 ? leaf : bark)
                    .multiplyScalar(0.8 + 0.3 * normal.y),
        ),
        paintShape(
            createLoft(
                [
                    { at: [1.02, 0, 0], size: [0.022, 0.012] },
                    { at: [1.12, 0, 0], size: [0.085, 0.022] },
                    { at: [1.28, 0, 0], size: [0.055, 0.016] },
                ],
                { sides: 4, start: 0, end: 0.18 },
            ),
            (_corner, normal) => paint.copy(tip).multiplyScalar(0.8 + 0.3 * normal.y),
        ),
    ]);

    // Arms with an elbow, a bark bracer, and a hand with a thumb.
    const half = limb / 2;
    const paintArm =
        (isLower: boolean): Paint =>
        (corner, _normal, middle) => {
            const isBracer = isLower && middle.y > -0.03 && middle.y < 0.095;
            paint.copy(isBracer ? bark : skin);
            // Darker near the shoulder, under the arm, and at the hand.
            const near = isLower
                ? 0.2 * ramp(corner.y, 0.12, 0.2)
                : 0.3 * ramp(corner.y, -0.1, -0.2);
            return paint.multiplyScalar(1 - near);
        };
    const upperArm = paintShape(
        mergeShapes([
            // The shoulder, where it turns against her chest.
            createKnob([0, -half, 0], 0.06),
            createUpright(
                [
                    [-0.17, 0, 0.06, 0.06, 0.062],
                    [-0.11, 0, 0.056, 0.054, 0.054],
                    [-0.05, 0, 0.05, 0.047, 0.047],
                    [0.01, 0, 0.053, 0.045, 0.046],
                    [0.08, 0, 0.046, 0.04, 0.042],
                    [0.14, 0, 0.037, 0.036, 0.036],
                    [half - 0.005, 0, 0.035, 0.035, 0.035],
                ],
                6,
                { start: 0.035, end: 0.025 },
            ),
        ]),
        paintArm(false),
    );
    const lowerArm = paintShape(
        mergeShapes([
            createUpright(
                [
                    [-0.18, 0, 0.037, 0.037, 0.037],
                    [-0.13, 0, 0.043, 0.043, 0.043],
                    [-0.06, 0, 0.043, 0.043, 0.042],
                    [0.02, 0, 0.038, 0.038, 0.037],
                    [0.1, 0, 0.031, 0.031, 0.03],
                    [0.135, 0, 0.026, 0.026, 0.025],
                    [0.155, 0, 0.036, 0.036, 0.024],
                    [half + 0.03, 0, 0.033, 0.033, 0.02],
                ],
                7,
                { start: 0.02, end: 0.02 },
            ),
            // The elbow.
            createKnob([0, -half, 0], 0.04),
            createLoft(
                [
                    { at: [0.03, half - 0.03, 0], size: [0.012, 0.014] },
                    { at: [0.05, half + 0.005, 0.01], size: [0.01, 0.011] },
                ],
                { up: [0, 0, 1], sides: 4, start: 0, end: 0.012 },
            ),
        ]),
        paintArm(true),
    );

    return {
        deer,
        tail,
        legs: legs.map((leg) => ({
            ...leg,
            thighShape: thigh(leg.x < 0, Math.sign(leg.z)),
            shinShape: shin(Math.sign(leg.z), leg.x < 0),
        })),
        waist: waistShape,
        chest,
        head,
        hair,
        spear,
        upperArm,
        lowerArm,
    };
}
