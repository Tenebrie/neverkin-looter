import * as THREE from 'three/webgpu';
import type { FeatherLook } from './birdFeathers.ts';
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
    [0, 0.094, 0.082, 0.112],
    [0.16, 0.08, 0.074, 0.084],
    [0.36, 0.067, 0.068, 0.072],
    [0.6, 0.061, 0.066, 0.066],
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

/** How far one ring is above the next while she stands. */
const APART = 0.031;

/** What lies under feathers: how far it reaches from the middle of the neck, this far around from ahead and this high. */
type Ground = (around: number, y: number) => number;

/** How finely clothes are looked at, all around and upwards, and between which heights over the lowest ring, in metres. */
const CELLS = { around: 36, high: 0.01, low: -0.3, top: 0.13 };

/** How far the neck itself reaches. Below its lowest ring, the chest goes on from there. */
const reachOnNeck: Ground = (around, y) => {
    const [front, back, side] = getWide(Math.min(1, Math.max(0, y / APART / (RINGS - 1))));
    const [ahead, aside] = [Math.cos(around), Math.sin(around)];
    return 1 / Math.hypot(ahead / (ahead > 0 ? front : back), aside / side);
};

/**
 * What feathers lie on that hang from the neck: over anything that is worn, and down from its edge rather than back under
 * it. So nothing that anyone sews has to know of them.
 */
function createGround(torso: readonly THREE.BufferGeometry[]): Ground {
    const rows = Math.ceil((CELLS.top - CELLS.low) / CELLS.high);
    const reach = new Float32Array(rows * CELLS.around);
    const toNeck = new THREE.Matrix4();
    placeOnBase(toNeck).invert();
    const [a, b, c, at] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
    ];
    const getColumn = (around: number) =>
        (Math.floor((around / Math.PI / 2 + 2) * CELLS.around) % CELLS.around) * rows;
    for (const shape of torso) {
        const position = shape.getAttribute('position');
        for (let first = 0; first + 2 < position.count; first += 3) {
            for (const [index, one] of [a, b, c].entries())
                one.fromBufferAttribute(position, first + index).applyMatrix4(toNeck);
            if (Math.max(a.y, b.y, c.y) < CELLS.low) continue;
            const far = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
            const parts = Math.max(1, Math.ceil(far / CELLS.high));
            for (let i = 0; i <= parts; i++)
                for (let j = 0; i + j <= parts; j++) {
                    at.copy(a).multiplyScalar((parts - i - j) / parts);
                    at.addScaledVector(b, i / parts).addScaledVector(c, j / parts);
                    const row = Math.floor((at.y - CELLS.low) / CELLS.high);
                    if (row < 0 || row >= rows) continue;
                    const cell = getColumn(Math.atan2(at.z, at.x)) + row;
                    reach[cell] = Math.max(reach[cell] ?? 0, Math.hypot(at.x, at.z));
                }
        }
    }
    for (let cell = reach.length - 2; cell >= 0; cell--)
        if ((cell + 1) % rows !== 0) reach[cell] = Math.max(reach[cell] ?? 0, reach[cell + 1] ?? 0);
    const beside = Math.PI / CELLS.around;
    return (around, y) => {
        const own = reachOnNeck(around, y);
        const row = Math.max(0, Math.floor((y - CELLS.low) / CELLS.high));
        if (row >= rows) return own;
        return Math.max(
            own,
            reach[getColumn(around - beside) + row] ?? 0,
            reach[getColumn(around + beside) + row] ?? 0,
        );
    };
}

/** One feather of the ruff, by where it lies on a neck that is stretched out straight. */
interface Hackle {
    /** How far around from ahead it begins, at which ring, and how much further around it ends. */
    around: number;
    ring: number;
    askew: number;
    long: number;
    wide: number;
    /** How far its tip stands off, and its middle besides that. */
    lift: number;
    puff: number;
    shape: keyof typeof PARTS;
    look: FeatherLook;
    isFlat: boolean;
}

/**
 * A few feathers that share where they point, the longest in the middle. `seed` makes each clump like no other, and
 * `spread` is how far apart its outer ones are, in radians.
 */
interface Clump extends Pick<
    Hackle,
    'around' | 'ring' | 'long' | 'wide' | 'lift' | 'puff' | 'shape'
> {
    seed: number;
    count: number;
    spread: number;
}

/**
 * Up the neck, each clump begins this much further around than the one before, as leaves do on a stem, so that they cover
 * everything and no two begin side by side. The first ones would begin above the highest ring, and do so on it instead.
 */
const LEAF = Math.PI * (3 - Math.sqrt(5));
const ON_NECK = { count: 28, top: 11.6, low: 2.6 };

/** Over the shoulders and the breast, on one side: how far around from ahead, at which ring, and how long. */
const MANTLE: readonly (readonly [around: number, ring: number, long: number])[] = [
    [0.1, 2.4, 0.235],
    [0.38, 1.1, 0.205],
    [0.74, 1.8, 0.215],
    [1.12, 0.6, 0.19],
    [1.55, 2, 0.19],
    [1.95, 0.9, 0.165],
    [2.4, 2, 0.15],
    [2.85, 1.2, 0.15],
];

function listClumps(): Clump[] {
    const onNeck = Array.from({ length: ON_NECK.count }, (_, index): Clump => {
        const seed = 700 + index * 13;
        const around = Math.PI + index * LEAF + (scatter(seed) - 0.5) * 0.3;
        const behind = ramp(-Math.cos(around), -0.4, 0.9);
        return {
            ...{ seed, around, count: 3, spread: 0.85, puff: 0, shape: 'straight' },
            ring: Math.min(
                RINGS - 1,
                ON_NECK.top - ((ON_NECK.top - ON_NECK.low) * index) / (ON_NECK.count - 1),
            ),
            long: (0.13 + 0.035 * behind) * (0.85 + 0.35 * scatter(seed + 1)),
            wide: 0.033,
            // Smooth down her throat, and shaggy behind.
            lift: 0.004 + (0.004 + 0.014 * behind) * scatter(seed + 2),
        };
    });
    const onShoulders = MANTLE.flatMap(([around, ring, long], index) =>
        [-1, 1].map((side): Clump => {
            const seed = 1300 + index * 17 + side;
            return {
                ...{ seed, count: 3, spread: 0.6, wide: 0.038, shape: 'bent' },
                around: side * around + (scatter(seed) - 0.5) * 0.24,
                ring: ring + (scatter(seed + 1) - 0.5) * 0.9,
                long: long * (0.82 + 0.36 * scatter(seed + 2)),
                lift: 0.008 + 0.018 * scatter(seed + 3),
                // Her breast is proud, and what is behind her is under her wings.
                puff: 0.012 + 0.014 * ramp(Math.cos(around), -0.2, 0.8),
            };
        }),
    );
    return [...onNeck, ...onShoulders];
}

/** Which colour a feather has that begins there: pale in front, and dark behind, with some of either among the others. */
function getColor({ pale, nape, main }: Plumage, around: number, ring: number, stray: number) {
    // Further ahead on the shoulders than on the neck.
    const low = ramp(ring, 3, 1.4);
    const behind = ramp(-Math.cos(around) + 0.3 * low + (stray - 0.5) * 0.9, -0.12, 0.3);
    return pale
        .clone()
        .lerp(nape, behind)
        .lerp(main, low * behind * 0.6);
}

function splitClump(plumage: Plumage, clump: Clump): Hackle[] {
    const { seed, count, spread, around, ring, long, wide, lift, puff, shape } = clump;
    const askew = (scatter(seed + 4) - 0.5) * 0.7;
    const { face } = plumage;
    return Array.from({ length: count }, (_, index): Hackle => {
        const own = seed + index * 0.37;
        // From -1 on one side of the clump to 1 on the other.
        const side = count > 1 ? (index / (count - 1)) * 2 - 1 : 0;
        const from = around + (side * spread) / 2;
        const behind = ramp(-Math.cos(from), -0.4, 0.9);
        const stray = 0.65 * scatter(seed + 5) + 0.35 * scatter(own + 5);
        return {
            around: from,
            ring: Math.min(RINGS - 1, ring - Math.abs(side) * 0.8 * scatter(own + 1)),
            // They lean towards each other a little, so that a clump ends in one ragged tip.
            askew: askew - side * 0.1,
            long: long * (1 - 0.34 * Math.abs(side)) * (0.9 + 0.2 * scatter(own + 2)),
            wide: wide * (1 - 0.2 * Math.abs(side)),
            lift: lift * (0.7 + 0.6 * scatter(own + 3)),
            puff,
            shape,
            look: lookLike(
                getColor(plumage, from, ring, stray),
                own,
                face.kind === 'streaked' && behind > 0.12 ? face.streaks : undefined,
                0.88 - 0.14 * behind,
            ),
            isFlat: lift < (shape === 'bent' ? 0.018 : 0.011),
        };
    });
}

/** Where along a feather its corners are, and how wide it is there. Those that bend over shoulders and clothes need more. */
const PARTS = {
    straight: { at: [0, 0.42, 1], widths: [0.5, 1, 0] },
    bent: { at: [0, 0.36, 0.7, 1], widths: [0.5, 1, 0.66, 0] },
} as const;
/** How finely the way down is followed, in metres. */
const STRIDE = 0.005;
/** A feather ends where it would get further out than this, as on an epaulette, but is at least so long, in metres. */
const ENDS = { out: 0.225, least: 0.075 };

/** Lays a feather down along what is under it, on a neck that is stretched out straight. */
function layHackle(hackle: Hackle, ground: Ground): THREE.BufferGeometry {
    const { around, ring, askew, wide, lift, puff, shape, look, isFlat } = hackle;
    /** The way down over the ground, as how far out and how high, and how far it is until there. */
    const way = [{ out: ground(around, ring * APART), y: ring * APART, far: 0 }];
    for (let last = way[0]!; last.far < hackle.long; last = way.at(-1)!) {
        const y = last.y - STRIDE;
        const out = ground(around + askew * (last.far / hackle.long), y);
        way.push({ out, y, far: last.far + Math.hypot(out - last.out, STRIDE) });
    }
    const beyond = way.find(({ out, far }) => out > ENDS.out && far > ENDS.least);
    const long = Math.min(hackle.long, beyond?.far ?? Infinity);
    const find = (far: number) => {
        const next = Math.max(
            1,
            way.findIndex((one) => one.far >= far),
        );
        const [from, to] = [way[next - 1]!, way[next]!];
        const share = Math.min(1, (far - from.far) / (to.far - from.far));
        return {
            out: from.out + (to.out - from.out) * share,
            y: from.y + (to.y - from.y) * share,
        };
    };
    const { at: parts, widths } = PARTS[shape];
    const spine = parts.map((part) => {
        const at = find(part * long);
        const [before, after] = [
            find(Math.max(0, part - 0.12) * long),
            find(Math.min(1, part + 0.12) * long),
        ];
        // Off the ground, whichever way that slants.
        const [drop, further] = [before.y - after.y, after.out - before.out];
        const above = 0.004 + lift * part ** 1.5 + puff * Math.sin(part * Math.PI);
        const off = (part === 0 ? -0.003 : above) / Math.hypot(drop, further);
        const angle = around + askew * part;
        const out = at.out + drop * off;
        return new THREE.Vector3(
            Math.cos(angle) * out,
            at.y + further * off,
            Math.sin(angle) * out,
        );
    });
    const along = spine.at(-1)!.clone().sub(spine[0]!).normalize();
    const angle = around + askew / 2;
    const out = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle)).cross(along).normalize();
    if (out.y + Math.cos(angle) * out.x + Math.sin(angle) * out.z < 0) out.negate();
    return createFeather({ spine, widths: widths.map((one) => one * wide), out, look, isFlat });
}

/**
 * Has each corner of what lies along a straight neck go with the ring that it is on, so that feathers bend as the neck
 * does. Held by their roots alone, they would stick out wherever it bends. Below the lowest ring, they lie on the chest.
 */
function drape(shape: THREE.BufferGeometry): Piece {
    const points = shape.getAttribute('position');
    const place = Array.from({ length: points.count }, (_, corner) => {
        const y = points.getY(corner);
        const ring = Math.min(RINGS - 1, Math.max(0, Math.round(y / APART)));
        points.setY(corner, y - ring * APART);
        return ring;
    });
    return { shape, place };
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

/** Where the lowest ring is, which stays as it is on the chest. */
function placeOnBase(place: THREE.Matrix4): THREE.Matrix4 {
    const up = BASE.way.clone().normalize();
    const forward = new THREE.Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize();
    return place.makeBasis(forward, up, forward.clone().cross(up)).setPosition(BASE.at);
}

/** Grows a neck between a chest and a head, and returns what bends it, over the shapes that are on the chest. */
export function growNeck(
    plumage: Plumage,
    { chest, head }: GrowingPlaces,
    material: THREE.Material,
): (torso: readonly THREE.BufferGeometry[]) => void {
    const hackles = listClumps().flatMap((clump) => splitClump(plumage, clump));
    const lay = (ground: Ground) =>
        drape(mergeShapes(hackles.map((hackle) => layHackle(hackle, ground))));
    const neck = createMovingPieces([createSkin(plumage), lay(reachOnNeck)], RINGS, 1.3, material);
    let covered: readonly THREE.BufferGeometry[] = [];
    neck.mesh.name = 'neck';
    chest.add(neck.mesh);
    const between = head.parent;
    return (torso) => {
        if (torso !== covered) neck.reshape(1, lay(createGround(torso)));
        covered = torso;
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
