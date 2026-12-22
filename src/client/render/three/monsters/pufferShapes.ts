import * as THREE from 'three/webgpu';
import type { Paint, Ring } from '../loftShapes.ts';
import { createLoft, mergeShapes, placeShape, ramp } from '../loftShapes.ts';
import type { BoneShape, BoneSpots } from './boneFigure.ts';
import { joinToBones } from './boneFigure.ts';
import type { Place } from './monsterShapes.ts';
import {
    createBar,
    createFan,
    createLostBoot,
    createLump,
    finishShape,
} from './waterFolkShapes.ts';

// A pufferfish 1.5 high at its eyes, before it swells, on two short legs, looking along x.
// `spitterModel.ts` swells it. Muted colours: its spots glow for the rest.

export type PufferBone =
    | 'hull'
    | 'belly'
    | 'spines'
    | 'mouth'
    | 'float'
    | 'eyeLeft'
    | 'eyeRight'
    | 'finLeft'
    | 'finRight'
    | 'tail'
    | 'legLeft'
    | 'legRight'
    | 'stove'
    | 'chimney'
    | 'puffOne'
    | 'puffTwo';

/** The middle of its belly, from which it swells. */
const MIDDLE = 0.8;
const EYE = { at: [0.2, 1.1, 0.27] as const, radius: 0.17 };
const CHIMNEY: Place = [-0.2, 1.1, 0.08];
const STOVE: Place = [0.02, 0.88, 0.38];

export const PUFFER_BONES: BoneSpots<PufferBone> = {
    hull: { at: [0, MIDDLE, 0] },
    belly: { at: [0, MIDDLE, 0], on: 'hull' },
    spines: { at: [0, MIDDLE, 0], on: 'hull' },
    mouth: { at: [0.46, 0.84, 0], on: 'hull' },
    float: { at: [0.6, 0.76, 0.1], on: 'mouth' },
    eyeLeft: { at: [EYE.at[0], EYE.at[1], -EYE.at[2]], on: 'hull' },
    eyeRight: { at: EYE.at, on: 'hull' },
    finLeft: { at: [-0.2, 0.76, -0.36], on: 'hull' },
    finRight: { at: [-0.2, 0.76, 0.36], on: 'hull' },
    tail: { at: [-0.48, 0.84, 0], on: 'hull' },
    legLeft: { at: [0, 0.48, -0.2] },
    legRight: { at: [0, 0.48, 0.2] },
    stove: { at: STOVE, on: 'hull' },
    chimney: { at: CHIMNEY, on: 'hull' },
    puffOne: { at: [CHIMNEY[0], 1.55, CHIMNEY[2]], on: 'hull' },
    puffTwo: { at: [CHIMNEY[0], 1.55, CHIMNEY[2]], on: 'hull' },
};

/** Its body along x: how far up, down and aside it reaches from its middle. */
const BODY = [
    [-0.5, 0.09, 0.02, 0.06],
    [-0.41, 0.19, 0.13, 0.17],
    [-0.27, 0.3, 0.28, 0.31],
    [-0.07, 0.37, 0.37, 0.41],
    [0.14, 0.36, 0.38, 0.41],
    [0.31, 0.27, 0.32, 0.33],
    [0.42, 0.17, 0.18, 0.21],
    [0.47, 0.12, 0.06, 0.12],
] as const;

/** Where its skin is, along x and around it, in radians from the top. */
function findSkin(x: number, angle: number): THREE.Vector3 {
    const after = Math.max(
        1,
        BODY.findIndex(([at]) => at >= x),
    );
    const [one, other] = [BODY[after - 1] ?? BODY[0], BODY[after] ?? BODY[0]];
    const part = (x - one[0]) / (other[0] - one[0]);
    const mix = (index: 1 | 2 | 3) => one[index] + (other[index] - one[index]) * part;
    const up = Math.cos(angle);
    return new THREE.Vector3(x, MIDDLE + up * (up > 0 ? mix(1) : mix(2)), Math.sin(angle) * mix(3));
}

interface Look {
    back: THREE.Color;
    flank: THREE.Color;
    belly: THREE.Color;
    spot: THREE.Color;
    fin: THREE.Color;
    spine: THREE.Color;
    lip: THREE.Color;
    iris: THREE.Color;
}

const FRESH: Look = {
    back: new THREE.Color(0x66753a),
    flank: new THREE.Color(0x93a052),
    belly: new THREE.Color(0xd8cfa6),
    spot: new THREE.Color(0x3c4a28),
    fin: new THREE.Color(0xb59a45),
    spine: new THREE.Color(0xe6dcb4),
    lip: new THREE.Color(0xb98473),
    iris: new THREE.Color(0xd9a02c),
};
/** What a stove in the belly does to a fish. */
const BAKED: Look = {
    back: new THREE.Color(0x6a4038),
    flank: new THREE.Color(0x9c5c43),
    belly: new THREE.Color(0xd0a982),
    spot: new THREE.Color(0x37282a),
    fin: new THREE.Color(0x8a4a38),
    spine: new THREE.Color(0x4a4040),
    lip: new THREE.Color(0x5a3c38),
    iris: new THREE.Color(0xe8b13a),
};
const IRON = new THREE.Color(0x6c625a);
const RUST = new THREE.Color(0x7d5140);
const WHITE = new THREE.Color(0xe9e4d2);
const BLACK = new THREE.Color(0x15131a);
const RED = new THREE.Color(0xb8473a);
const SMOKE = new THREE.Color(0xc4bab4);

const paint = new THREE.Color();

/** The round part of it, with its spots, which glow. */
function createBelly({ back, flank, belly, spot }: Look, hasStove: boolean) {
    const sides = 12;
    const shape = createLoft(
        BODY.map(([x, up, below, side]): Ring => ({ at: [x, MIDDLE, 0], size: [up, side], below })),
        {
            angles: Array.from({ length: sides }, (_, index) => ((index + 0.5) / sides) * 6.2832),
            start: 0,
            end: 0,
        },
    );
    // Two faces side by side at most, so that they stay spots, and none on its belly.
    const isSpot = ({ x, y, z }: THREE.Vector3) => {
        const ring = BODY.findIndex(([at]) => at > x);
        const side = Math.round((Math.atan2(z, y - MIDDLE) / Math.PI / 2) * sides) + sides;
        return y > MIDDLE - 0.02 && (ring + side) % 2 === 0 && (ring * 3 + side) % 5 < 2;
    };
    const by: Paint = (corner, normal, middle) => {
        if (isSpot(middle)) return paint.copy(spot);
        paint.copy(flank).lerp(back, ramp(normal.y, 0.35, 0.85));
        paint.lerp(belly, ramp(normal.y, 0.12, -0.35));
        return paint.multiplyScalar(1 - 0.4 * ramp(corner.y, 0.58, 0.42));
    };
    return finishShape(shape, by, {
        vary: 0.06,
        shine: (_corner, normal, middle) =>
            isSpot(middle) ? 1 : hasStove ? 0.45 * ramp(normal.y, 0.3, -0.5) : 0,
    });
}

/** Spines all around. Short stubble while its bone is small, and standing out once that grows. */
function createSpines({ spine, back }: Look, hasStove: boolean) {
    const rows = [-0.36, -0.22, -0.06, 0.1, 0.25];
    const spines = rows.flatMap((x, row) =>
        Array.from({ length: 9 }, (_, index) => {
            const angle = ((index + (row % 2) / 2 + 0.25) / 9) * Math.PI * 2;
            const isLow = Math.cos(angle) < -0.85;
            // Not in its eyes, under its feet, or through its chimney.
            const isEye = x > 0 && Math.cos(angle) > 0.35 && Math.abs(Math.sin(angle)) > 0.3;
            const isDoor = hasStove && Math.abs(x) < 0.25 && Math.sin(angle) > 0.7;
            if (isLow || isEye || isDoor) return [];
            const skin = findSkin(x, angle);
            const out = new THREE.Vector3(x * 1.1, 0, 0)
                .add(new THREE.Vector3(0, Math.cos(angle), Math.sin(angle)))
                .normalize();
            const root = skin.clone().addScaledVector(out, -0.05);
            const shape = createLoft(
                [
                    { at: root.toArray(), size: [0.035, 0.035] },
                    { at: root.clone().addScaledVector(out, 0.02).toArray(), size: [0.034, 0.034] },
                ],
                { up: [0.9, 0.1, 0.4], sides: 4, end: 0.26 },
            );
            const by: Paint = (corner) =>
                paint.copy(back).lerp(spine, ramp(corner.distanceTo(root), 0.05, 0.12));
            return [
                finishShape(shape, by, {
                    shine: hasStove
                        ? (corner) => ramp(corner.distanceTo(root), 0.14, 0.27) * 0.8
                        : 0,
                }),
            ];
        }).flat(),
    );
    return mergeShapes(spines);
}

/** A goggling eye on the side given, with a tired lid. */
function createEye(side: 1 | -1, { back, iris }: Look) {
    const { at, radius } = EYE;
    const middle = new THREE.Vector3(at[0], at[1], at[2] * side);
    const out = new THREE.Vector3(0.6, 0.62, side * 0.72).normalize();
    const ring = (along: number, size: number): Ring => ({
        at: middle
            .clone()
            .addScaledVector(out, along * radius)
            .toArray(),
        size: [size * radius, size * radius],
    });
    const spot = { up: [0, 1, 0] as const, sides: 8 };
    const ball = createLoft([ring(-0.7, 0.75), ring(0, 1), ring(0.62, 0.84), ring(0.84, 0.58)], {
        ...spot,
        end: 0,
    });
    const pupil = createLoft([ring(0.85, 0.36), ring(0.92, 0.33)], { ...spot, sides: 6, end: 0 });
    // Flat on the pupil, in its upper corner.
    const glint = createLoft([ring(0.92, 0.12), ring(0.95, 0.11)], { ...spot, sides: 4, end: 0 });
    const upwards = new THREE.Vector3(0, 1, 0).addScaledVector(out, -out.y).normalize();
    glint.translate(...upwards.multiplyScalar(radius * 0.16).toArray());
    const lid = createLoft([ring(-0.75, 0.85), ring(0, 1.12), ring(0.5, 1.02)], {
        up: [0, 1, 0],
        angles: [-1.5, -0.75, 0, 0.75, 1.5],
    });
    // Without its lower half, which the ball fills.
    return mergeShapes([
        finishShape(ball, (_corner, _normal, face) =>
            paint.copy(face.clone().sub(middle).dot(out) > radius * 0.78 ? iris : WHITE),
        ),
        finishShape(pupil, () => paint.copy(BLACK)),
        finishShape(glint, () => paint.copy(WHITE), { shine: 0.15 }),
        finishShape(lid, back, { vary: 0.05 }),
    ]);
}

/** Lips that pout, two teeth, and a throat that glows. */
function createMouth({ lip }: Look) {
    const at = (x: number, size: number): Ring => ({ at: [x, 0.84, 0], size: [size, size * 1.2] });
    const lips = createLoft([at(0.42, 0.13), at(0.52, 0.12), at(0.58, 0.15), at(0.63, 0.12)], {
        sides: 8,
        end: -0.05,
    });
    const teeth = [-1, 1].map((side) =>
        createBar([0.6, 0.915, side * 0.043], [0.655, 0.9, side * 0.043], 0.045, 0.038),
    );
    const isThroat = ({ x, y, z }: THREE.Vector3) => x > 0.57 && Math.hypot(y - 0.84, z) < 0.05;
    return mergeShapes([
        finishShape(
            lips,
            (corner, normal) =>
                isThroat(corner)
                    ? paint.copy(BLACK)
                    : paint.copy(lip).multiplyScalar(0.9 + 0.2 * normal.y),
            { shine: (corner) => (isThroat(corner) ? 1.4 : 0) },
        ),
        ...teeth.map((tooth) => finishShape(tooth, WHITE)),
    ]);
}

/** The one that got away: a hook in its lip, with the line and the float still on it. */
function createFloat(): THREE.BufferGeometry {
    const line = createBar([0.6, 0.78, 0.1], [0.62, 0.5, 0.14], 0.008);
    const float = createLoft(
        [
            { at: [0.62, 0.54, 0.14], size: [0.03, 0.03] },
            { at: [0.62, 0.47, 0.14], size: [0.075, 0.075] },
            { at: [0.62, 0.42, 0.14], size: [0.055, 0.055] },
        ],
        { up: [1, 0, 0], sides: 6, start: 0.03, end: 0.03 },
    );
    return mergeShapes([
        finishShape(createLump([0.6, 0.78, 0.1], 0.025, 4), IRON),
        finishShape(line, WHITE),
        finishShape(float, (_corner, _normal, middle) => paint.copy(middle.y > 0.47 ? RED : WHITE)),
    ]);
}

/** A stubby leg, with a webbed foot, or in a boot. */
function createLeg(side: 1 | -1, { flank, fin }: Look, inBoot: boolean) {
    const z = side * 0.2;
    const leg = createLoft(
        [
            { at: [0, 0.5, z], size: [0.12, 0.11] },
            { at: [0.03, 0.27, z * 1.1], size: [0.075, 0.07] },
            { at: [0, 0.05, z * 1.15], size: [0.055, 0.055] },
        ],
        { up: [1, 0, 0], sides: 6, end: 0 },
    );
    const foot = inBoot
        ? placeShape(createLostBoot(), [0, 0, z * 1.15], [0, -side * 0.25, 0])
        : finishShape(
              createFan([-0.04, 0.05, z * 1.15], [0.32, -0.03, side * 0.07], [0, 0, 0.17], {
                  root: 0.045,
                  notch: 0.72,
              }),
              fin,
          );
    return mergeShapes([
        finishShape(leg, (corner) =>
            paint.copy(flank).multiplyScalar(0.62 + 0.3 * ramp(corner.y, 0.45, 0.1)),
        ),
        foot,
    ]);
}

/** A stove's door in its side, with a fire behind the bars. */
function createStoveDoor() {
    const frame = createLoft(
        [-0.05, 0.05].map((z): Ring => ({ at: [0, 0, z], size: [0.2, 0.2] })),
        { angles: [0.6, 2.54, 3.74, 5.68], end: 0 },
    );
    const bars = [-0.035, 0.035].map((x) =>
        createBar([x, -0.15, 0.065], [x, 0.15, 0.065], 0.017, 0.017, [1, 0, 0]),
    );
    const handle = createBar([0.13, 0.03, 0.105], [0.13, -0.06, 0.105], 0.022, 0.022, [1, 0, 0]);
    const isFire = ({ z }: THREE.Vector3, normal: THREE.Vector3) => z > 0.04 && normal.z > 0.9;
    const door = mergeShapes([
        finishShape(frame, (corner, normal) => paint.copy(isFire(corner, normal) ? RUST : IRON), {
            shine: (corner, normal) => (isFire(corner, normal) ? 1.6 : 0),
        }),
        ...bars.map((bar) => finishShape(bar, IRON)),
        finishShape(handle, RUST),
        // The rim around the fire, standing out from it.
        ...[-1, 1].flatMap((end) => [
            finishShape(
                createBar([-0.14, end * 0.165, 0.06], [0.14, end * 0.165, 0.06], 0.03),
                IRON,
            ),
            finishShape(
                createBar(
                    [end * 0.13, -0.19, 0.06],
                    [end * 0.13, 0.19, 0.06],
                    0.03,
                    0.03,
                    [1, 0, 0],
                ),
                IRON,
            ),
        ]),
    ]);
    // Turned up a little, as its flank is, where the camera sees it.
    return placeShape(door, STOVE, [-0.45, 0.05, 0]);
}

/** A crooked stovepipe out of its back, held by a sticking plaster. */
function createChimney() {
    const [x, y, z] = CHIMNEY;
    const pipe = createLoft(
        [
            { at: [x, y - 0.08, z], size: [0.085, 0.085] },
            { at: [x - 0.01, y + 0.17, z], size: [0.08, 0.08] },
            { at: [x - 0.06, y + 0.36, z + 0.02], size: [0.08, 0.08] },
            { at: [x - 0.065, y + 0.37, z + 0.02], size: [0.115, 0.115] },
            { at: [x - 0.085, y + 0.44, z + 0.025], size: [0.115, 0.115] },
        ],
        { up: [1, 0, 0], sides: 7, end: -0.03 },
    );
    const isFire = ({ y: high }: THREE.Vector3, normal: THREE.Vector3) =>
        high > y + 0.38 && normal.y > 0.6;
    const plaster = [-0.6, 0.9].map((turn) =>
        placeShape(
            createBar([-0.13, 0, 0], [0.13, 0, 0], 0.012, 0.042),
            [x + 0.14, y + 0.05, z - 0.07],
            [-0.1, turn, -0.25],
        ),
    );
    return mergeShapes([
        finishShape(
            pipe,
            (corner, normal, middle) =>
                isFire(corner, normal)
                    ? paint.copy(BLACK)
                    : paint.copy(middle.y > y + 0.2 && middle.y < y + 0.36 ? RUST : IRON),
            { vary: 0.08, shine: (corner, normal) => (isFire(corner, normal) ? 1.2 : 0) },
        ),
        ...plaster.map((strip) => finishShape(strip, new THREE.Color(0xd9b79a))),
    ]);
}

export interface PufferShapes {
    solid: THREE.BufferGeometry;
    thin: THREE.BufferGeometry;
}

const built = new Map<boolean, PufferShapes>();

/** Its shapes, built once for each kind, since building them takes a while. */
export function getPufferShapes(hasStove: boolean): PufferShapes {
    const shapes = built.get(hasStove) ?? createPufferShapes(hasStove);
    built.set(hasStove, shapes);
    return shapes;
}

function createPufferShapes(hasStove: boolean): PufferShapes {
    const look = hasStove ? BAKED : FRESH;
    const fin = (shape: THREE.BufferGeometry) => finishShape(shape, look.fin, { vary: 0.09 });
    const solid: BoneShape<PufferBone>[] = [
        ['belly', createBelly(look, hasStove)],
        ['mouth', createMouth(look)],
        ['eyeLeft', createEye(-1, look)],
        ['eyeRight', createEye(1, look)],
    ];
    const thin: BoneShape<PufferBone>[] = [
        ['spines', createSpines(look, hasStove)],
        ['tail', fin(createFan([-0.44, 0.84, 0], [-0.36, 0.06, 0], [0, 0.24, 0.1], { rays: 7 }))],
        ['finLeft', fin(createFan([-0.2, 0.76, -0.32], [-0.12, 0.05, -0.32], [0.2, 0, 0]))],
        ['finRight', fin(createFan([-0.2, 0.76, 0.32], [-0.12, 0.05, 0.32], [0.2, 0, 0]))],
        ['legLeft', createLeg(-1, look, !hasStove)],
        ['legRight', createLeg(1, look, false)],
    ];
    if (hasStove) {
        solid.push(['chimney', createChimney()], ['stove', createStoveDoor()]);
        for (const bone of ['puffOne', 'puffTwo'] as const)
            thin.push([bone, finishShape(createLump(PUFFER_BONES[bone].at, 0.18, 6), SMOKE)]);
    } else {
        thin.push(
            ['float', createFloat()],
            // Its back fin is where the other has a chimney.
            [
                'belly',
                fin(createFan([-0.22, 1.1, 0], [-0.17, 0.2, 0], [0.13, 0.06, 0], { rays: 4 })),
            ],
        );
    }
    return { solid: joinToBones(PUFFER_BONES, solid), thin: joinToBones(PUFFER_BONES, thin) };
}
