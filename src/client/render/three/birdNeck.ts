import * as THREE from 'three/webgpu';
import { createFeather, lookLike, scatter } from './birdFeathers.ts';
import type { Plumage } from './birdPlumage.ts';
import { mergeShapes, ramp } from './loftShapes.ts';
import type { Piece } from './movingPieces.ts';
import { createMovingPieces } from './movingPieces.ts';
import type { GrowingPlaces } from './personShapes.ts';

// The neck of a bird person: long, bent in an S, and as many joints as it has rings. Its ends are held by the chest and by
// the head, and whatever those do, it runs smoothly from one to the other.

/** Where it comes out of the chest and which way it goes there, and the same for how it enters the head, from its middle. */
const BASE = { at: new THREE.Vector3(-0.004, 0.55, 0), way: new THREE.Vector3(0.04, 0.5, 0) };
const INTO = { at: new THREE.Vector3(-0.042, -0.055, 0), way: new THREE.Vector3(0.34, 0.36, 0) };
const RINGS = 11;
const SIDES = 10;
/** How far it reaches ahead, back and to either side, at each of a few rings. */
const WIDE: readonly (readonly [part: number, front: number, back: number, side: number])[] = [
    [0, 0.094, 0.086, 0.132],
    [0.16, 0.082, 0.08, 0.112],
    [0.36, 0.07, 0.072, 0.088],
    [0.6, 0.061, 0.066, 0.07],
    [0.82, 0.059, 0.066, 0.065],
    [1, 0.06, 0.07, 0.067],
];

function getWide(part: number): readonly [front: number, back: number, side: number] {
    const next = Math.max(
        1,
        WIDE.findIndex(([at]) => at >= part),
    );
    const [low, high] = [WIDE[next - 1]!, WIDE[next]!];
    const share = (part - low[0]) / (high[0] - low[0]);
    const mix = (index: 1 | 2 | 3) => low[index] + (high[index] - low[index]) * share;
    return [mix(1), mix(2), mix(3)];
}
/** A spot on a ring, as seen from its middle, and which way is out there. */
function findOnRing(ring: number, around: number): { at: THREE.Vector3; out: THREE.Vector3 } {
    const [front, back, side] = getWide(ring / (RINGS - 1));
    const [ahead, aside] = [Math.cos(around), Math.sin(around)];
    const far = ahead > 0 ? front : back;
    return {
        at: new THREE.Vector3(ahead * far, 0, aside * side),
        out: new THREE.Vector3(ahead / far, 0, aside / side).normalize(),
    };
}

/** What is under the feathers: a tube whose rings turn by themselves. */
function createSkin({ pale, nape }: Plumage): Piece {
    const points: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const place: number[] = [];
    const paint = new THREE.Color();
    for (let ring = 0; ring + 1 < RINGS; ring++)
        for (let side = 0; side < SIDES; side++) {
            const [from, to] = [side, side + 1].map((one) => (one / SIDES) * Math.PI * 2) as [
                number,
                number,
            ];
            const { out } = findOnRing(ring, (from + to) / 2);
            paint.copy(Math.cos((from + to) / 2) < -0.2 ? nape : pale).multiplyScalar(0.85);
            const corners = [
                [ring, from],
                [ring + 1, from],
                [ring + 1, to],
                [ring, from],
                [ring + 1, to],
                [ring, to],
            ] as const;
            for (const [own, around] of corners) {
                points.push(...findOnRing(own, around).at.toArray());
                normals.push(...out.toArray());
                colors.push(paint.r, paint.g, paint.b);
                place.push(own);
            }
        }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    shape.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return { shape, place };
}

/** At which rings a row of feathers begins, how many, how long they are in front and how much longer behind. */
const ROWS = [
    { ring: 10, count: 9, long: 0.13, behind: 0.04, off: 0.002 },
    { ring: 8, count: 9, long: 0.135, behind: 0.04, off: 0.003 },
    { ring: 6, count: 9, long: 0.14, behind: 0.035, off: 0.008 },
    { ring: 4, count: 10, long: 0.145, behind: 0.03, off: 0.02 },
    // The last lies over whatever she wears.
    { ring: 2, count: 11, long: 0.17, behind: 0, off: 0.045 },
] as const;

/** How far one ring is above the next while she stands. */
const APART = 0.031;
/** How much further a feather is from the neck with each ring that it reaches down, in metres. */
const STANDS_OFF = 0.0035;

/**
 * Lays feathers that begin at a ring along the neck below: each of their corners goes with the ring that it lies on, so they
 * bend as the neck does. Held by their roots alone, they would stick out wherever it bends.
 */
function drape(shape: THREE.BufferGeometry, ring: number): Piece {
    const points = shape.getAttribute('position');
    const place = Array.from({ length: points.count }, (_, corner) => {
        const [x, y, z] = [points.getX(corner), points.getY(corner), points.getZ(corner)];
        const down = Math.min(ring, Math.max(0, -y / APART));
        const steps = Math.round(down);
        const [ahead, back, side] = getWide(ring / (RINGS - 1));
        const around = Math.atan2(z / side, x / (x > 0 ? ahead : back));
        const { at, out } = findOnRing(ring - down, around);
        // The neck is wider down there, and tips stand off a little, or it would look like a bandage.
        const wider = at.sub(findOnRing(ring, around).at).addScaledVector(out, down * STANDS_OFF);
        points.setXYZ(corner, x + wider.x, y + steps * APART, z + wider.z);
        return ring - steps;
    });
    return { shape, place };
}

/** Rows of them from the head down, each over the next, longer and shaggier at the back. */
function createHackles({ pale, nape, face }: Plumage): Piece[] {
    return ROWS.map(({ ring, count, long, behind: more, off }, row) => {
        const shapes = Array.from({ length: count }, (_, index) => {
            // Even rows have one in the middle of the back, and odd ones two beside it.
            const around = Math.PI + ((index + (row % 2) / 2) / count) * Math.PI * 2;
            const { at: root, out } = findOnRing(ring, around);
            const behind = ramp(-Math.cos(around), -0.4, 0.9);
            // Smooth down her throat, except for the last ones.
            const lies = row < ROWS.length - 1 ? behind : 1;
            const seed = ring * 31 + index;
            const tip = root.clone().addScaledVector(out, off * lies + 0.006 * behind);
            tip.y -= (long + more * behind) * (0.86 + 0.28 * scatter(seed + 0.7));
            const middle = root
                .clone()
                .lerp(tip, 0.4)
                .addScaledVector(out, 0.002 + 0.005 * lies + off * 0.12);
            const isMarked = face.kind === 'streaked' && behind > 0.12;
            return createFeather({
                spine: [root.addScaledVector(out, -0.003), middle, tip],
                widths: [0.02, 0.034 + 0.006 * row, 0],
                out,
                isFlat: row < ROWS.length - 1 && behind < 0.7,
                look: lookLike(
                    behind > 0.5 ? nape : pale,
                    seed,
                    isMarked ? face.streaks : undefined,
                    0.93 - 0.17 * behind,
                ),
            });
        });
        return drape(mergeShapes(shapes), ring);
    });
}

const [start, end, startWay, endWay] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
];
const [at, along, ahead, aside] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
];
const toChest = new THREE.Matrix4();

/** Grows a neck between a chest and a head, and returns what bends it. */
export function growNeck(
    plumage: Plumage,
    { chest, head }: GrowingPlaces,
    material: THREE.Material,
): () => void {
    const pieces = [createSkin(plumage), ...createHackles(plumage)];
    const neck = createMovingPieces(pieces, RINGS, 1.3, material);
    neck.mesh.name = 'neck';
    chest.add(neck.mesh);
    const between = head.parent;
    return () => {
        head.updateMatrix();
        toChest.copy(head.matrix);
        // What keeps the head level lies between it and the chest.
        if (between && between !== chest) {
            between.updateMatrix();
            toChest.premultiply(between.matrix);
        }
        start.copy(BASE.at);
        startWay.copy(BASE.way);
        end.copy(INTO.at).applyMatrix4(toChest);
        endWay.copy(INTO.way).transformDirection(toChest).multiplyScalar(INTO.way.length());
        const turned = head.rotation.y;
        for (const [ring, place] of neck.places.entries()) {
            const part = ring / (RINGS - 1);
            const [two, three] = [part * part, part * part * part];
            at.copy(start)
                .multiplyScalar(2 * three - 3 * two + 1)
                .addScaledVector(startWay, three - 2 * two + part)
                .addScaledVector(end, 3 * two - 2 * three)
                .addScaledVector(endWay, three - two);
            along
                .copy(start)
                .multiplyScalar(6 * two - 6 * part)
                .addScaledVector(startWay, 3 * two - 4 * part + 1)
                .addScaledVector(end, 6 * part - 6 * two)
                .addScaledVector(endWay, 3 * two - 2 * part)
                .normalize();
            // Every joint turns a little of the way that the head is turned.
            const turn = turned * part * part * (3 - 2 * part);
            ahead.set(Math.cos(turn), 0, -Math.sin(turn));
            ahead.addScaledVector(along, -ahead.dot(along)).normalize();
            aside.crossVectors(ahead, along);
            place.makeBasis(ahead, along, aside).setPosition(at);
        }
        neck.write();
    };
}
