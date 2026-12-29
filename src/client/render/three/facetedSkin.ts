import * as THREE from 'three/webgpu';
import type { Paint } from './loftShapes.ts';
import { createLoft, paintShape } from './loftShapes.ts';

// A body part of few large faces that knows where its surface is, so that eyes, markings and feathers can lie exactly on
// it without a texture.

type Three = readonly [number, number, number];

/** As in `createUpright`, but always level: its height, its middle, and how far it reaches ahead, back and to the sides. */
export type SkinRing = readonly [y: number, x: number, front: number, back: number, side: number];
/** A spot on a skin: how far around from straight ahead to the right, in radians, and how high. */
export type Spot = readonly [around: number, y: number];

type Corner = THREE.Vector3;
/** Half of a face: its corners as spots and where those are, which way each points out, and which way it looks. */
interface Facet {
    spots: readonly [Spot, Spot, Spot];
    at: readonly [Corner, Corner, Corner];
    outs: readonly [Corner, Corner, Corner];
    normal: THREE.Vector3;
}

/** A surface of flat faces on which something can lie. */
export interface Surface {
    /** Where a spot is, `above` metres over the surface, and which way its face looks. */
    find: (spot: Spot, above?: number) => { at: THREE.Vector3; out: THREE.Vector3 };
    /** All of it between two sides, which are counted from straight ahead, also to the left. It may have more. */
    list: (from: number, to: number) => readonly Facet[];
    sides: number;
}

export interface Skin extends Surface {
    /** Open at the bottom, and `top` metres higher in its middle than its last ring. */
    createShape: (top?: number) => THREE.BufferGeometry;
}

/** What looks down is lit as if it looked ahead, or else a throat would be nearly black. */
const lighten = (out: THREE.Vector3) => out.setY(Math.max(-0.12, out.y)).normalize();

const createShapeOf = (corners: readonly { at: THREE.Vector3; normal: THREE.Vector3 }[]) => {
    const shape = new THREE.BufferGeometry();
    const read = (one: THREE.Vector3) => one.toArray();
    const points = corners.flatMap(({ at }) => read(at));
    const normals = corners.flatMap(({ normal }) => read(normal));
    shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    shape.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    return shape;
};

/** Between the corners of a triangle, by how much of each. */
const blend = (
    [a, b, c]: readonly [Corner, Corner, Corner],
    [u, v, w]: readonly [number, number, number],
) => a.clone().multiplyScalar(u).addScaledVector(b, v).addScaledVector(c, w);

/** How much of each corner of a facet there is at a spot inside of it. */
function weigh({ spots: [a, b, c] }: Facet, [x, y]: Spot): [number, number, number] {
    const whole = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    const v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / whole;
    const w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / whole;
    return [1 - v - w, v, w];
}

/** `rings` go from the bottom to the top. */
export function createSkin(rings: readonly SkinRing[], sides: number): Skin {
    const slice = (Math.PI * 2) / sides;
    const corner = (row: number, index: number) => {
        const [y, x, front, back, side] = rings[row] ?? [0, 0, 0, 0, 0];
        const [ahead, aside] = [Math.cos(index * slice), Math.sin(index * slice)];
        return new THREE.Vector3(x + ahead * (ahead >= 0 ? front : back), y, aside * side);
    };
    /** Both halves of a face look the same way, so that it reads as one. */
    const getNormal = (row: number, index: number) => {
        const [a, b] = [corner(row, index), corner(row, index + 1)];
        const [d, c] = [corner(row + 1, index), corner(row + 1, index + 1)];
        return c.sub(a).cross(b.sub(d)).normalize();
    };
    /** Between all the faces that meet at a corner. */
    const getOut = (row: number, index: number) => {
        const out = new THREE.Vector3();
        for (const near of [row - 1, row])
            if (near >= 0 && near + 1 < rings.length)
                out.add(getNormal(near, index)).add(getNormal(near, index - 1));
        return out.normalize();
    };
    const listFace = (row: number, index: number): Facet[] => {
        const normal = lighten(getNormal(row, index));
        const make = (...corners: readonly (readonly [number, number])[]) => {
            const read = <Value>(one: (row: number, index: number) => Value) =>
                corners.map(([up, along]) => one(row + up, index + along)) as [Value, Value, Value];
            return {
                spots: read((at, along): Spot => [along * slice, rings[at]?.[0] ?? 0]),
                at: read(corner),
                outs: read(getOut),
                normal,
            };
        };
        return [make([0, 0], [1, 1], [0, 1]), make([0, 0], [1, 0], [1, 1])];
    };
    const list = (from: number, to: number): Facet[] =>
        Array.from({ length: to - from }, (_, index) =>
            rings.slice(1).flatMap((_ring, row) => listFace(row, from + index)),
        ).flat();
    return {
        sides,
        list,
        createShape(top = 0) {
            const last = rings.length - 1;
            const [height, x] = rings[last] ?? [0, 0];
            const tip = new THREE.Vector3(x, height + top, 0);
            const lid = Array.from({ length: sides }, (_, index) => {
                const [a, b] = [corner(last, index), corner(last, index + 1)];
                const normal = tip.clone().sub(a).cross(b.clone().sub(a)).normalize();
                return [a, tip, b].map((at) => ({ at, normal }));
            });
            return createShapeOf([
                ...list(0, sides).flatMap(({ at, normal }) =>
                    at.map((one) => ({ at: one, normal })),
                ),
                ...lid.flat(),
            ]);
        },
        find([around, y], above = 0) {
            const next = rings.findIndex(([height]) => height > y);
            const row = Math.max(0, (next === -1 ? rings.length - 1 : next) - 1);
            const [low, high] = [rings[row]?.[0] ?? 0, rings[row + 1]?.[0] ?? 0];
            const spot: Spot = [around, Math.min(high, Math.max(low, y))];
            const facets = listFace(row, Math.floor(around / slice));
            const facet = facets.find((one) => weigh(one, spot).every((part) => part > -1e-6));
            if (!facet) throw new Error('No such spot');
            const at = blend(facet.at, weigh(facet, spot)).addScaledVector(facet.normal, above);
            // Below its lower edge it goes on straight down, for feathers that hang over it.
            if (y < low) at.y = y;
            return { at, out: facet.normal.clone() };
        },
    };
}

/**
 * The front of a shape that something else made, such as a head, as a skin. It is as it is there, so what lies on it neither
 * floats nor sinks in.
 */
export function createSurfaceOf(shape: THREE.BufferGeometry): Surface {
    const position = shape.getAttribute('position');
    const key = ({ x, y, z }: THREE.Vector3) => [x, y, z].map((one) => one.toFixed(4)).join();
    const faces = Array.from({ length: position.count / 3 }, (_, face) => {
        const at = [0, 1, 2].map((corner) =>
            new THREE.Vector3().fromBufferAttribute(position, face * 3 + corner),
        ) as [Corner, Corner, Corner];
        const [a, b, c] = at;
        const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
        return { at, normal };
        // Behind the middle, going around has no end.
    }).filter(({ at }) => at.every(({ x }) => x > 0.01));
    const outs = new Map<string, THREE.Vector3>();
    for (const { at, normal } of faces)
        for (const one of at)
            outs.set(key(one), (outs.get(key(one)) ?? new THREE.Vector3()).add(normal));
    for (const out of outs.values()) out.normalize();
    const facets = faces.map(({ at, normal }): Facet => {
        const read = <Value>(one: (corner: Corner) => Value) =>
            at.map(one) as [Value, Value, Value];
        return {
            at,
            normal,
            spots: read((one): Spot => [Math.atan2(one.z, one.x), one.y]),
            outs: read((one) => outs.get(key(one)) ?? normal),
        };
    });
    return {
        sides: 1,
        list: () => facets,
        find(spot, above = 0) {
            const facet = facets.find((one) => weigh(one, spot).every((part) => part > -1e-6));
            if (!facet) throw new Error('No such spot');
            const at = blend(facet.at, weigh(facet, spot)).addScaledVector(facet.normal, above);
            return { at, out: facet.normal.clone() };
        },
    };
}

/** What of an outline is inside of a facet, both as seen on the skin. */
function clip(outline: readonly Spot[], { spots: [a, b, c] }: Facet): Spot[] {
    const edges = [
        [a, b, c],
        [b, c, a],
        [c, a, b],
    ] as const;
    return edges.reduce<Spot[]>(
        (left, [from, to, inside]) => {
            const measure = ([x, y]: Spot) =>
                (to[0] - from[0]) * (y - from[1]) - (to[1] - from[1]) * (x - from[0]);
            const way = Math.sign(measure(inside));
            return left.flatMap((spot, index) => {
                const next = left[(index + 1) % left.length] ?? spot;
                const [now, then] = [measure(spot) * way, measure(next) * way];
                const part = now / (now - then);
                const crossing: Spot = [
                    spot[0] + (next[0] - spot[0]) * part,
                    spot[1] + (next[1] - spot[1]) * part,
                ];
                return [...(now >= 0 ? [spot] : []), ...(now * then < 0 ? [crossing] : [])];
            });
        },
        [...outline],
    );
}

/** Something flat that lies on a skin within an outline, such as a marking. It is cut to the faces under it. */
export function layOnSkin(
    skin: Surface,
    outline: readonly Spot[],
    above: number,
    color: THREE.Color,
): THREE.BufferGeometry {
    const slice = (Math.PI * 2) / skin.sides;
    const arounds = outline.map(([around]) => around / slice);
    const facets = skin.list(Math.floor(Math.min(...arounds)), Math.ceil(Math.max(...arounds)));
    const corners = facets.flatMap((facet) => {
        const spots = clip(outline, facet);
        if (spots.length < 3) return [];
        const flat = spots.map(([x, y]) => new THREE.Vector2(x, y));
        return THREE.ShapeUtils.triangulateShape(flat, []).flatMap((triangle) => {
            const at = triangle.map((index) => {
                const weights = weigh(facet, spots[index] ?? [0, 0]);
                return blend(facet.at, weights).addScaledVector(blend(facet.outs, weights), above);
            }) as [Corner, Corner, Corner];
            const [a, b, c] = at;
            const way = b.clone().sub(a).cross(c.clone().sub(a));
            if (way.lengthSq() < 1e-16) return [];
            const ordered = way.dot(facet.normal) > 0 ? [a, b, c] : [a, c, b];
            return ordered.map((one) => ({ at: one, normal: facet.normal }));
        });
    });
    return paintShape(createShapeOf(corners), () => color, 0);
}

/** A broad feather that comes out of `root` and runs to a sharp `tip`, folded along its middle. `out` is its upper side. */
export const createPlume = (root: Three, tip: Three, width: number, out: Three) => {
    const at = (part: number): Three => [
        root[0] + (tip[0] - root[0]) * part,
        root[1] + (tip[1] - root[1]) * part,
        root[2] + (tip[2] - root[2]) * part,
    ];
    const long = Math.hypot(tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]);
    return createLoft(
        [
            { at: at(0), size: [width * 0.05, width * 0.3], below: width * 0.05 },
            { at: at(0.36), size: [width * 0.15, width], below: width * 0.05 },
        ],
        { up: out, sides: 4, start: 0, end: long * 0.64 },
    );
};

interface Feather {
    width: number;
    /** How far its tip stands off, in metres. */
    off: number;
    paint: Paint;
}

/** A feather that comes out of a skin at one spot and points to another. */
export function growFeather(
    skin: Skin,
    from: Spot,
    to: Spot,
    { width, off, paint }: Feather,
): THREE.BufferGeometry {
    const [root, tip] = [skin.find(from, -0.005), skin.find(to, off)];
    const out = root.out.clone().add(tip.out).normalize();
    return paintShape(
        createPlume(root.at.toArray(), tip.at.toArray(), width, out.toArray()),
        paint,
    );
}
