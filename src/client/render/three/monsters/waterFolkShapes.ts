import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import { createLoft, mergeShapes, paintShape, ramp } from '../loftShapes.ts';
import type { Place } from './monsterShapes.ts';

// What the spitters and the rimeling are both made of. Every shape is painted, and has a `shine`, so
// that they can be joined, see `boneFigure.ts`.

/** How brightly a corner glows in the colour of its owner, from 0 to 1. */
type Shine =
    number | ((corner: THREE.Vector3, normal: THREE.Vector3, middle: THREE.Vector3) => number);

/** Reused by every painter, which hands it back before the next call. */
const paint = new THREE.Color();

/** Paints a shape, and sets how much of it glows. */
export function finishShape(
    shape: THREE.BufferGeometry,
    by: Paint | THREE.Color,
    { vary, shine = 0 }: { vary?: number; shine?: Shine } = {},
): THREE.BufferGeometry {
    paintShape(
        shape,
        by instanceof THREE.Color
            ? // Lighter on top, and darker below, as if it had always stood in this light.
              (_corner, normal) => paint.copy(by).multiplyScalar(0.88 + 0.18 * normal.y)
            : by,
        vary,
    );
    const position = shape.getAttribute('position');
    const normals = shape.getAttribute('normal');
    const values = new Float32Array(position.count);
    if (typeof shine === 'number') values.fill(shine);
    else {
        const [corner, normal, middle] = [
            new THREE.Vector3(),
            new THREE.Vector3(),
            new THREE.Vector3(),
        ];
        for (let index = 0; index < position.count; index++) {
            const face = index - (index % 3);
            if (index === face) {
                middle.set(0, 0, 0);
                for (const at of [face, face + 1, face + 2])
                    middle.add(corner.fromBufferAttribute(position, at));
                middle.divideScalar(3);
            }
            normal.fromBufferAttribute(normals, index);
            values[index] = shine(corner.fromBufferAttribute(position, index), normal, middle);
        }
    }
    shape.setAttribute('shine', new THREE.BufferAttribute(values, 1));
    return shape;
}

/** A box between two points, as high and as wide as it says, from its middle. `up` may not run along it. */
export function createBar(
    from: Place,
    to: Place,
    high: number,
    wide = high,
    up: Place = [0, 1, 0],
): THREE.BufferGeometry {
    const corner = Math.atan2(wide, high);
    const reach = Math.hypot(high, wide);
    return createLoft(
        [from, to].map((at) => ({ at, size: [reach, reach] as const })),
        {
            up,
            angles: [corner, Math.PI - corner, Math.PI + corner, -corner],
            start: 0,
            end: 0,
        },
    );
}

/** A small faceted lump. */
export function createLump(at: Place, radius: number, sides = 5): THREE.BufferGeometry {
    const [x, y, z] = at;
    return createLoft(
        [-0.45, 0.45].map((part) => ({
            at: [x, y + radius * part, z] as const,
            size: [radius, radius] as const,
        })),
        { up: [1, 0, 0], sides, start: radius * 0.55, end: radius * 0.55 },
    );
}

/**
 * A pleated fin: rays from `at` along `way`, spread out to both sides along `across`, every other
 * one shorter, seen from either side.
 */
export function createFan(
    at: Place,
    way: Place,
    across: Place,
    { rays = 5, root = 0.05, notch = 0.8, pleat = 0.02, round = 0.25 } = {},
): THREE.BufferGeometry {
    const [from, along, aside] = [at, way, across].map((one) => new THREE.Vector3(...one));
    if (!from || !along || !aside) return new THREE.BufferGeometry();
    const lift = new THREE.Vector3().crossVectors(along, aside).normalize();
    const lines = Array.from({ length: rays }, (_, index) => {
        const part = (index / (rays - 1)) * 2 - 1;
        const long = (index % 2 === 0 ? 1 : notch) * (1 - round * part ** 2);
        const high = index % 2 === 0 ? pleat : -pleat;
        return [
            from.clone().addScaledVector(aside, part * root),
            from
                .clone()
                .addScaledVector(along, long)
                .addScaledVector(aside, part)
                .addScaledVector(lift, high),
        ] as const;
    });
    const points: number[] = [];
    lines.slice(1).forEach(([near, far], index) => {
        const [before, tip] = lines[index] ?? [near, far];
        for (const corner of [before, tip, far, before, far, near]) points.push(...corner);
        for (const corner of [before, far, tip, before, near, far]) points.push(...corner);
    });
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    shape.computeVertexNormals();
    return shape;
}

const RUBBER = new THREE.Color(0xc79a2e);
const SOLE = new THREE.Color(0x4a3a26);

/**
 * A docker's rubber boot, standing on the ground with its toe along x. There was one pair: a spitter
 * wears the one, and the other froze into a rimeling.
 */
export function createLostBoot(): THREE.BufferGeometry {
    const shaft = createLoft(
        (
            [
                [0.03, 0.02, 0.1],
                [0.14, 0.01, 0.1],
                [0.27, 0.02, 0.125],
                [0.3, 0.02, 0.14],
            ] as const
        ).map(([y, x, size]) => ({ at: [x, y, 0] as const, size: [size, size] as const })),
        { up: [1, 0, 0], sides: 6, end: 0 },
    );
    const toe = createLoft(
        [
            { at: [0, 0.075, 0], size: [0.075, 0.095] },
            { at: [0.15, 0.065, 0], size: [0.065, 0.105] },
        ],
        { sides: 6, end: 0.07 },
    );
    const sole = createBar([-0.1, 0.018, 0], [0.2, 0.018, 0], 0.018, 0.1);
    const inside = new THREE.Color(0x2a2418);
    return mergeShapes([
        finishShape(shaft, (corner, normal) =>
            normal.y > 0.9
                ? paint.copy(inside)
                : paint
                      .copy(RUBBER)
                      .multiplyScalar(0.7 + 0.35 * ramp(corner.y, 0.02, 0.24) + 0.1 * normal.y),
        ),
        finishShape(toe, RUBBER),
        finishShape(sole, SOLE),
    ]);
}
