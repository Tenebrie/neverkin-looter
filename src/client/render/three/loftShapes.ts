import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Three = readonly [number, number, number];

/** A cross-section of a loft: where its middle is, and how far it reaches from there. */
export interface Ring {
    at: Three;
    /** How far it reaches towards `up`, and to either side. */
    size: readonly [number, number];
    /** How far it reaches away from `up`, when that differs. */
    below?: number;
}

export interface LoftOptions {
    /** Which way is up in every ring, as near as the path allows. */
    up?: Three;
    /** How many corners each ring has, evenly spread, starting at `up`. */
    sides?: number;
    /** Where the corners are instead, in radians from `up` towards the side. */
    angles?: readonly number[];
    /** How much narrower the half away from `up` is, from 0 to 1, as a keel or a belly. */
    pinch?: number;
    /** How much further the corners near `up` reach, as a ridge along the top. */
    ridge?: number;
    /**
     * How far each end comes to a point beyond its ring. 0 closes it flat, and an end without one
     * stays open.
     */
    start?: number;
    end?: number;
}

/**
 * Cross-sections joined along a path, as a boat's hull is built: flat faces, every corner its own,
 * with normals that point out. Each quad between two rings is shaded as one face.
 */
export function createLoft(
    rings: readonly Ring[],
    options: LoftOptions = {},
): THREE.BufferGeometry {
    const { up = [0, 1, 0], sides = 8, pinch = 0, ridge = 0, start, end } = options;
    const angles =
        options.angles ??
        Array.from({ length: sides }, (_, index) => (index / sides) * Math.PI * 2);
    const middles = rings.map(({ at }) => new THREE.Vector3(...at));
    const frames = rings.map(({ size, below = size[0] }, index) => {
        const middle = middles[index] ?? new THREE.Vector3();
        const ahead = new THREE.Vector3()
            .subVectors(middles[index + 1] ?? middle, middles[index - 1] ?? middle)
            .normalize();
        const towards = new THREE.Vector3(...up);
        towards.addScaledVector(ahead, -towards.dot(ahead)).normalize();
        const side = new THREE.Vector3().crossVectors(ahead, towards);
        const corners = angles.map((angle) => {
            const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
            const width = size[1] * (1 - pinch * Math.max(0, -cos) ** 2);
            return middle
                .clone()
                .addScaledVector(
                    towards,
                    cos >= 0 ? cos * size[0] * (1 + ridge * cos ** 4) : cos * below,
                )
                .addScaledVector(side, sin * width);
        });
        /** Each corner with the next one around. */
        const edges = corners.map(
            (corner, index) => [corner, corners[index + 1] ?? corners[0] ?? corner] as const,
        );
        return { middle, ahead, edges };
    });

    const points: number[] = [];
    const normals: number[] = [];
    /** A triangle, turned so that it faces `out`, and the way it faces. Undefined if it has no area. */
    const turn = (
        a: THREE.Vector3,
        b: THREE.Vector3,
        c: THREE.Vector3,
        out: THREE.Vector3,
    ): { corners: THREE.Vector3[]; normal: THREE.Vector3 } | undefined => {
        const normal = new THREE.Vector3().crossVectors(
            new THREE.Vector3().subVectors(b, a),
            new THREE.Vector3().subVectors(c, a),
        );
        if (normal.lengthSq() < 1e-14) return undefined;
        const isOut = normal.dot(out) >= 0;
        return {
            corners: isOut ? [a, b, c] : [a, c, b],
            normal: normal.normalize().multiplyScalar(isOut ? 1 : -1),
        };
    };
    /** Adds triangles that all face the way given. */
    const add = (triangles: (ReturnType<typeof turn> | undefined)[], normal: THREE.Vector3) => {
        for (const triangle of triangles) {
            if (!triangle) continue;
            for (const { x, y, z } of triangle.corners) {
                points.push(x, y, z);
                normals.push(normal.x, normal.y, normal.z);
            }
        }
    };
    frames.slice(1).forEach((after, index) => {
        const before = frames[index] ?? after;
        const axis = new THREE.Vector3().lerpVectors(before.middle, after.middle, 0.5);
        before.edges.forEach(([a, b], corner) => {
            const [d, c] = after.edges[corner] ?? [a, b];
            const out = new THREE.Vector3().addVectors(a, c).multiplyScalar(0.5).sub(axis);
            // Both halves of a quad face the same way, so that it reads as one flat face.
            const halves = [turn(a, b, c, out), turn(a, c, d, out)];
            const normal = new THREE.Vector3();
            for (const half of halves) if (half) normal.add(half.normal);
            add(halves, normal.normalize());
        });
    });
    for (const [reach, frame, sign] of [
        [start, frames[0], -1],
        [end, frames[frames.length - 1], 1],
    ] as const) {
        if (reach === undefined || !frame) continue;
        const out = frame.ahead.clone().multiplyScalar(sign);
        const tip = frame.middle.clone().addScaledVector(out, reach);
        for (const [a, b] of frame.edges) {
            const triangle = turn(tip, a, b, out);
            if (triangle) add([triangle], triangle.normal);
        }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    shape.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    return shape;
}

/** Rings along y, each with its middle at `x` and reaching forward, back and to the sides. */
export function createUpright(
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

/**
 * A faceted ball where two parts bend against each other, so that they meet at every angle.
 * `back` is how far it reaches behind, as the point of a hock.
 */
export function createKnob(
    at: Three,
    radius: number,
    back = radius,
    sides = 6,
): THREE.BufferGeometry {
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
}

/** A flat, pointed blade, such as a leaf: from `from` towards `to`, widest a third along. */
export function createBlade(
    from: Three,
    to: Three,
    width: number,
    flat: Three,
): THREE.BufferGeometry {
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

/** Moves, turns and sizes a shape, in place. */
export function placeShape(
    shape: THREE.BufferGeometry,
    at: Three,
    turn: Three = [0, 0, 0],
    size: number | Three = 1,
): THREE.BufferGeometry {
    const scale = typeof size === 'number' ? [size, size, size] : size;
    shape.applyMatrix4(
        new THREE.Matrix4().compose(
            new THREE.Vector3(...at),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
            new THREE.Vector3(...scale),
        ),
    );
    return shape;
}

/**
 * The colour of a face's corner, from where the corner is, which way the face looks, and where the
 * face's middle is. Choose what a face is made of from its middle, so that the border follows its
 * edges, and shade it from the corner, so that light and shadow run smoothly across it.
 */
export type Paint = (
    corner: THREE.Vector3,
    normal: THREE.Vector3,
    middle: THREE.Vector3,
) => THREE.Color;

/**
 * Colours every corner of a shape, as `color` for a material with `vertexColors`. Each face is
 * a little lighter or darker than the next, by up to `vary`, so a surface is many faces rather than
 * one colour. Faces that look the same way get the same.
 */
export function paintShape(
    shape: THREE.BufferGeometry,
    paint: Paint,
    vary = 0.035,
): THREE.BufferGeometry {
    if (!shape.hasAttribute('normal')) shape.computeVertexNormals();
    const position = shape.getAttribute('position');
    const normals = shape.getAttribute('normal');
    const colors = new Float32Array(position.count * 3);
    const [corner, normal, middle] = [
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
    ];
    // From the way a face looks, so that both halves of a quad get the same.
    const random = ({ x, y, z }: THREE.Vector3) => {
        const hash = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
        return hash - Math.floor(hash);
    };
    for (let face = 0; face < position.count; face += 3) {
        middle.set(0, 0, 0);
        for (let index = face; index < face + 3; index++)
            middle.add(corner.fromBufferAttribute(position, index));
        middle.divideScalar(3);
        normal.fromBufferAttribute(normals, face);
        const shift = 1 + (random(normal) * 2 - 1) * vary;
        for (let index = face; index < face + 3; index++) {
            corner.fromBufferAttribute(position, index);
            const { r, g, b } = paint(corner, normal, middle);
            colors.set([r * shift, g * shift, b * shift], index * 3);
        }
    }
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return shape;
}

/** The same shape without the faces that nobody sees, by where their corners are. */
export function dropFaces(
    shape: THREE.BufferGeometry,
    isHidden: (corner: THREE.Vector3) => boolean,
): THREE.BufferGeometry {
    const position = shape.getAttribute('position');
    const corner = new THREE.Vector3();
    const kept = Array.from({ length: position.count / 3 }, (_, face) => face * 3)
        .map((first) => [first, first + 1, first + 2])
        .filter((face) =>
            face.some((index) => !isHidden(corner.fromBufferAttribute(position, index))),
        )
        .flat();
    const left = new THREE.BufferGeometry();
    for (const [name, one] of Object.entries(shape.attributes)) {
        const { array, itemSize } = one as THREE.BufferAttribute;
        const values = kept.flatMap((index) =>
            Array.from(array.slice(index * itemSize, (index + 1) * itemSize)),
        );
        left.setAttribute(name, new THREE.Float32BufferAttribute(values, itemSize));
    }
    return left;
}

/** Joins painted shapes into one, to be drawn at once. */
export const mergeShapes = (shapes: readonly THREE.BufferGeometry[]): THREE.BufferGeometry =>
    mergeGeometries([...shapes]);

/** Turns what is made for the right side into its counterpart for the left one, in place. */
export function mirrorShape(shape: THREE.BufferGeometry): THREE.BufferGeometry {
    for (const [name, one] of Object.entries(shape.attributes)) {
        const isWay = name === 'position' || name === 'normal';
        const { array, itemSize } = one as THREE.BufferAttribute;
        if (isWay) for (let index = 2; index < array.length; index += 3) array[index]! *= -1;
        // The other way around, or else its faces would look inwards.
        for (let face = 0; face < array.length; face += itemSize * 3) {
            const [second, third] = [face + itemSize, face + itemSize * 2];
            const kept = array.slice(second, third);
            array.copyWithin(second, third, third + itemSize);
            array.set(kept, third);
        }
    }
    return shape;
}

/** A colour, less saturated and darker, in the way the eye sees it. */
export function mute(hex: number, saturation: number, lightness: number): THREE.Color {
    const hsl = { h: 0, s: 0, l: 0 };
    new THREE.Color(hex).getHSL(hsl, THREE.SRGBColorSpace);
    return new THREE.Color().setHSL(
        hsl.h,
        hsl.s * saturation,
        hsl.l * lightness,
        THREE.SRGBColorSpace,
    );
}

/** From 0 at `from` to 1 at `to`, smoothly, either way round. */
export function ramp(value: number, from: number, to: number): number {
    const part = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return part * part * (3 - 2 * part);
}
