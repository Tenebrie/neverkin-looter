import * as THREE from 'three/webgpu';
import type { Paint, Ring } from '../loftShapes.ts';
import { createBlade, createLoft, mergeShapes, placeShape, ramp } from '../loftShapes.ts';
import type { BoneShape, BoneSpots } from './boneFigure.ts';
import { joinToBones } from './boneFigure.ts';
import type { Place } from './monsterShapes.ts';
import { createFan, createLostBoot, createLump, finishShape } from './waterFolkShapes.ts';

// Deep water that stood up and froze on the way, 1.3 high, looking along x. All of it is opaque, as
// a crowd of see-through bodies would be slow and sort badly: the ice is cut away around the fish.

export type RimelingBone =
    'splash' | 'column' | 'crest' | 'fish' | 'fishTail' | 'arm' | 'hand' | 'stump';

/** The middle of the window in its chest, and which way that looks: ahead, and up at the camera. */
const WINDOW: Place = [0.17, 0.93, 0];
const OUT = new THREE.Vector3(0.7, 0.71, 0).normalize();

export const RIMELING_BONES: BoneSpots<RimelingBone> = {
    splash: { at: [0, 0, 0] },
    column: { at: [0, 0.1, 0] },
    crest: { at: [-0.08, 0.95, 0], on: 'column' },
    fish: { at: WINDOW, on: 'column' },
    fishTail: { at: [0.1, 0.98, -0.2], on: 'fish' },
    arm: { at: [0.02, 0.86, 0.26], on: 'column' },
    hand: { at: [0.14, 0.56, 0.46], on: 'arm' },
    stump: { at: [0.02, 0.8, -0.26], on: 'column' },
};

const DEEP = new THREE.Color(0x2b5a78);
const WATER = new THREE.Color(0x4a8aa6);
const ICE = new THREE.Color(0xa4cfdc);
const FOAM = new THREE.Color(0xe4f2f2);
const HOLLOW = new THREE.Color(0x173448);
const FISH = new THREE.Color(0xf0843c);
const FISH_PALE = new THREE.Color(0xffe0b8);
const BLACK = new THREE.Color(0x15131a);

const paint = new THREE.Color();

/** Darker and deeper at the bottom, and ice at the top. */
const paintWater: Paint = (corner, normal, middle) => {
    // Lighter currents that wind up around it.
    const around = Math.atan2(middle.z, middle.x) - middle.y * 3.2;
    const isCurrent = Math.sin(around * 2) > 0.55;
    return paint
        .copy(DEEP)
        .lerp(WATER, ramp(corner.y, 0.05, 0.6))
        .lerp(ICE, ramp(corner.y, 0.6, 1.15) * 0.7 + 0.2 * ramp(normal.y, 0.3, 0.9))
        .lerp(ICE, isCurrent ? 0.4 : 0)
        .multiplyScalar(0.85 + 0.2 * normal.y);
};

/** Water with foam at its tips, from so far away from a spot. */
const paintFoam =
    (from: Place, start: number, end: number): Paint =>
    (corner, normal) => {
        const far = Math.hypot(corner.x - from[0], corner.y - from[1], corner.z - from[2]);
        return paint
            .copy(WATER)
            .lerp(ICE, ramp(far, 0, start))
            .lerp(FOAM, ramp(far, start, end))
            .multiplyScalar(0.88 + 0.14 * normal.y);
    };

/** Turns a shape around the up axis, further the higher it is, as a waterspout. */
function twist(shape: THREE.BufferGeometry, turn: number): THREE.BufferGeometry {
    const position = shape.getAttribute('position');
    for (let index = 0; index < position.count; index++) {
        const [x, y, z] = [position.getX(index), position.getY(index), position.getZ(index)];
        const [cos, sin] = [Math.cos(y * turn), Math.sin(y * turn)];
        position.setXYZ(index, x * cos - z * sin, y, x * sin + z * cos);
    }
    shape.computeVertexNormals();
    return shape;
}

/** The water it stands on and rises from, narrow at the waist and wide at the shoulders. */
function createColumn() {
    const shape = twist(
        createLoft(
            (
                [
                    [0, 0.44],
                    [0.1, 0.4],
                    [0.26, 0.29],
                    [0.46, 0.22],
                    [0.66, 0.26],
                    [0.86, 0.31],
                    [1.02, 0.24],
                    [1.12, 0.12],
                ] as const
            ).map(([y, size]): Ring => ({ at: [0, y, 0], size: [size, size] })),
            { up: [1, 0, 0], sides: 9, end: 0.03 },
        ),
        1.5,
    );
    return finishShape(shape, paintWater, { vary: 0.1 });
}

/** A breaking wave for a head, thrown back over its shoulders in tongues with foam on the tips. */
function createCrest() {
    const from: Place = [-0.06, 0.95, 0];
    const tongues = [-2, -1, 0, 1, 2].map((index) => {
        const aside = index * 0.12;
        const high = 0.4 - Math.abs(index) * 0.09;
        const ring = (part: number, back: number, size: number): Ring => ({
            at: [from[0] - back, from[1] + high * part, aside * (0.8 + part)],
            size: [size * 0.55, size],
        });
        return finishShape(
            createLoft([ring(-0.3, 0, 0.12), ring(0.5, 0.1, 0.115), ring(1, 0.06, 0.07)], {
                up: [1, 0, 0],
                sides: 5,
                end: 0.14,
            }),
            paintFoam(from, 0.22, 0.42),
            { vary: 0.08, shine: (corner) => 0.25 * ramp(corner.y, 1.1, 1.4) },
        );
    });
    return mergeShapes(tongues);
}

/** A window of clear ice in its chest: a pale rim, and the dark of deep water in it. */
function createWindow() {
    const at = (out: number): Place =>
        new THREE.Vector3(...WINDOW).addScaledVector(OUT, out).toArray();
    const rim = createLoft(
        [
            { at: at(-0.1), size: [0.27, 0.3] },
            { at: at(0.07), size: [0.23, 0.29] },
            { at: at(0.09), size: [0.19, 0.255] },
        ],
        { up: [0, 1, 0], sides: 8, end: 0 },
    );
    const inside = new THREE.Vector3();
    const isHollow = (normal: THREE.Vector3, corner: THREE.Vector3) =>
        normal.dot(OUT) > 0.95 &&
        inside
            .copy(corner)
            .sub(new THREE.Vector3(...WINDOW))
            .dot(OUT) > 0.08;
    return finishShape(
        rim,
        (corner, normal) =>
            isHollow(normal, corner) ? paint.copy(HOLLOW) : paint.copy(ICE).lerp(FOAM, 0.35),
        { vary: 0.08, shine: (corner, normal) => (isHollow(normal, corner) ? 0.1 : 0.3) },
    );
}

/** Lays a shape made facing z, with its nose along x, into the window. */
function layInWindow(shape: THREE.BufferGeometry): THREE.BufferGeometry {
    const along = new THREE.Vector3(0, 0, 1);
    const up = new THREE.Vector3().crossVectors(OUT, along).normalize();
    // A little askew: it was on its way somewhere.
    const askew = 0.22;
    const nose = along.clone().multiplyScalar(Math.cos(askew)).addScaledVector(up, Math.sin(askew));
    const top = new THREE.Vector3().crossVectors(OUT, nose);
    shape.applyMatrix4(new THREE.Matrix4().makeBasis(nose, top, OUT));
    return shape.translate(...new THREE.Vector3(...WINDOW).addScaledVector(OUT, 0.1).toArray());
}

/** The fish: caught mid-swim, mouth open, and not over the surprise yet. */
function createFish() {
    const body = createLoft(
        (
            [
                [-0.2, 0.035, 0.03],
                [-0.08, 0.1, 0.055],
                [0.06, 0.125, 0.07],
                [0.16, 0.09, 0.06],
                [0.215, 0.045, 0.045],
            ] as const
        ).map(([x, high, wide]): Ring => ({ at: [x, 0, 0], size: [high, wide] })),
        { sides: 8, start: 0, end: -0.02 },
    );
    const fins = [
        createFan([0.02, 0.1, 0], [-0.09, 0.1, 0], [0.08, 0.02, 0], { rays: 4, pleat: 0.01 }),
        createFan([0.04, -0.03, 0.065], [-0.1, -0.05, 0.03], [0.02, 0.05, 0], { rays: 4 }),
    ];
    const ring = (z: number, size: number): Ring => ({ at: [0.125, 0.03, z], size: [size, size] });
    const eye = createLoft([ring(0.03, 0.062), ring(0.08, 0.056)], { sides: 7, end: 0 });
    const pupil = createLoft([ring(0.08, 0.028), ring(0.09, 0.026)], { sides: 5, end: 0 });
    return layInWindow(
        mergeShapes([
            finishShape(
                body,
                (corner, _normal, middle) => {
                    if (middle.x > 0.213) return paint.copy(BLACK);
                    // Two pale bands, as on a clownfish.
                    const isBand = Math.abs(middle.x + 0.13) < 0.035;
                    return paint
                        .copy(isBand ? FISH_PALE : FISH)
                        .lerp(FISH_PALE, 0.7 * ramp(corner.y, -0.02, -0.1));
                },
                { vary: 0.08 },
            ),
            ...fins.map((fin) => finishShape(fin, FISH_PALE)),
            finishShape(eye, FOAM, { shine: 0.2 }),
            finishShape(pupil, () => paint.copy(BLACK)),
        ]),
    );
}

/** Its tail, which didn't make it into the ice, and still flaps. */
const createFishTail = () =>
    layInWindow(
        finishShape(
            createFan([-0.18, 0, 0.01], [-0.23, 0, 0.03], [0, 0.15, 0], {
                notch: 0.62,
                round: -0.1,
            }),
            FISH,
            { vary: 0.12 },
        ),
    );

/** The upper part of the arm that it strikes with, as a wave that swells towards the hand. */
function createArm() {
    return finishShape(
        createLoft(
            [
                { at: [-0.02, 0.92, 0.18], size: [0.1, 0.12] },
                { at: [0.05, 0.74, 0.38], size: [0.1, 0.1] },
                { at: [0.14, 0.54, 0.47], size: [0.115, 0.115] },
            ],
            { up: [1, 0, 0], sides: 6, start: 0, end: 0.04 },
        ),
        paintWater,
        { vary: 0.1 },
    );
}

/** Its hand: a curl of water that ends in icicles. */
function createHand() {
    const palm: Place = [0.24, 0.36, 0.5];
    const shape = createLoft(
        [
            { at: [0.13, 0.6, 0.46], size: [0.09, 0.09] },
            { at: [0.19, 0.46, 0.49], size: [0.14, 0.16] },
            { at: palm, size: [0.11, 0.17] },
        ],
        { up: [1, 0, 0], sides: 6, start: 0.03, end: 0.02 },
    );
    const claws = [-1.4, -0.45, 0.45, 1.4].map((index) =>
        createBlade(
            [palm[0] - 0.02, palm[1] + 0.05, palm[2] + index * 0.085],
            [palm[0] + 0.15, palm[1] - 0.17, palm[2] + index * 0.13],
            0.065,
            [1, 0.7, 0],
        ),
    );
    return mergeShapes([
        finishShape(shape, paintFoam([0.13, 0.6, 0.46], 0.2, 0.5), { vary: 0.08 }),
        ...claws.map((claw) =>
            finishShape(claw, FOAM, { shine: (corner) => 0.45 * ramp(corner.y, 0.4, 0.2) }),
        ),
    ]);
}

/** The other arm froze before it was done. */
function createStump() {
    const drips = [
        [0.02, 0.5, -0.46, 0.05],
        [0.1, 0.56, -0.43, 0.04],
    ] as const;
    return mergeShapes([
        finishShape(
            createLoft(
                [
                    { at: [-0.02, 0.86, -0.18], size: [0.1, 0.11] },
                    { at: [0.03, 0.7, -0.38], size: [0.085, 0.085] },
                ],
                { up: [1, 0, 0], sides: 6, start: 0, end: 0.05 },
            ),
            paintWater,
            { vary: 0.1 },
        ),
        ...drips.map(([x, y, z, width]) =>
            finishShape(createBlade([x, 0.72, z + 0.07], [x + 0.02, y, z], width, [1, 0, 0]), ICE),
        ),
    ]);
}

/** Foam and splinters of ice around its foot, and what it picked up from the harbour's floor. */
function createSplash() {
    const shards = Array.from({ length: 9 }, (_, index) => {
        const angle = ((index + 0.3 * (index % 3)) / 9) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const reach = 0.5 + 0.07 * (index % 3);
        const from: Place = [cos * 0.34, 0.02, sin * 0.34];
        return finishShape(
            createBlade(from, [cos * reach, 0.17 + 0.07 * (index % 2), sin * reach], 0.13, [
                -cos,
                1,
                -sin,
            ]),
            paintFoam(from, 0.12, 0.26),
            { vary: 0.08 },
        );
    });
    const bubbles = (
        [
            [0.4, 0.05, 0.22, 0.06],
            [0.3, 0.05, -0.38, 0.07],
            [-0.12, 0.05, 0.45, 0.05],
        ] as const
    ).map(([x, y, z, size]) => finishShape(createLump([x, y, z], size), FOAM));
    return mergeShapes([...shards, ...bubbles]);
}

export interface RimelingShapes {
    solid: THREE.BufferGeometry;
    thin: THREE.BufferGeometry;
}

let built: RimelingShapes | undefined;

/** Its shapes, built once, since building them takes a while. */
export function getRimelingShapes(): RimelingShapes {
    built ??= createRimelingShapes();
    return built;
}

function createRimelingShapes(): RimelingShapes {
    const solid: BoneShape<RimelingBone>[] = [
        ['column', createColumn()],
        ['column', createWindow()],
        ['crest', createCrest()],
        ['arm', createArm()],
        ['hand', createHand()],
        ['stump', createStump()],
    ];
    const thin: BoneShape<RimelingBone>[] = [
        ['splash', createSplash()],
        ['fish', createFish()],
        ['fishTail', createFishTail()],
        // Heel up in its back, where it washed in.
        ['column', placeShape(createLostBoot(), [-0.2, 0.34, -0.14], [0.35, 2.7, 0.75])],
    ];
    return { solid: joinToBones(RIMELING_BONES, solid), thin: joinToBones(RIMELING_BONES, thin) };
}
