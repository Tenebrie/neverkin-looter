import * as THREE from 'three/webgpu';

// The small feathers of a bird person's head and neck. They are light enough for whole rows of them: folded along the
// middle, so that light falls differently on either half, and darker at the root, where the one before lies over them.

export interface FeatherLook {
    /** At its root, in the shade of others, and at its tip. */
    root: THREE.Color;
    tip: THREE.Color;
    /** A sliver along its middle. */
    mark?: THREE.Color | undefined;
    /** From here on, as a part of its length, it has the colour of `end` instead, with a hard edge. */
    band?: { from: number; end: THREE.Color } | undefined;
}

export interface FeatherShape {
    /** Along its middle, from the root to the tip. */
    spine: readonly THREE.Vector3[];
    /** How far it reaches to either side at each of those. */
    widths: readonly number[];
    /** The side that is seen, square to the feather or nearly so. */
    out: THREE.Vector3;
    look: FeatherLook;
    /** How high its middle is over its edges, compared to its width. */
    fold?: number;
    /** Whether it lies so close that nobody sees its other side, which then isn't there. */
    isFlat?: boolean;
}

const paint = new THREE.Color();

/** A pointed feather, as thin as paper, which is seen from both sides. */
export function createFeather({
    spine,
    widths,
    out,
    look,
    fold = 0.17,
    isFlat = false,
}: FeatherShape): THREE.BufferGeometry {
    const points: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const lengths = spine.map((at, index) => at.distanceTo(spine[index - 1] ?? at));
    const whole = lengths.reduce((sum, one) => sum + one, 0);
    let far = 0;
    const rows = spine.map((middle, index) => {
        far += lengths[index] ?? 0;
        const along = (spine[index + 1] ?? middle).clone().sub(spine[index - 1] ?? middle);
        const aside = along.cross(out).normalize();
        const width = widths[index] ?? 0;
        return {
            part: far / whole,
            left: middle.clone().addScaledVector(aside, -width),
            right: middle.clone().addScaledVector(aside, width),
            ridge: middle.clone().addScaledVector(out, width * fold),
        };
    });
    type Corner = readonly [at: THREE.Vector3, part: number];
    const add = (
        corners: readonly [Corner, Corner, Corner],
        isUpper: boolean,
        one?: THREE.Color,
    ) => {
        const [a, b, c] = corners.map(([at]) => at) as [
            THREE.Vector3,
            THREE.Vector3,
            THREE.Vector3,
        ];
        const way = b.clone().sub(a).cross(c.clone().sub(a));
        if (way.lengthSq() < 1e-16) return;
        way.normalize();
        const isTurned = way.dot(out) > 0 !== isUpper;
        if (isTurned) way.negate();
        const [first, second, third] = corners;
        const middle = (first[1] + second[1] + third[1]) / 3;
        const isBand = look.band !== undefined && middle > look.band.from;
        for (const [at, part] of isTurned ? [first, third, second] : corners) {
            points.push(at.x, at.y, at.z);
            normals.push(way.x, way.y, way.z);
            if (one) paint.copy(one);
            else if (isBand && look.band) paint.copy(look.band.end);
            else paint.copy(look.root).lerp(look.tip, Math.min(1, part * 1.25));
            if (!isUpper) paint.multiplyScalar(0.72);
            colors.push(paint.r, paint.g, paint.b);
        }
    };
    for (const [index, next] of rows.slice(1).entries()) {
        const row = rows[index] ?? next;
        const [near, away] = [row.part, next.part];
        for (const side of ['left', 'right'] as const) {
            add(
                [
                    [row.ridge, near],
                    [row[side], near],
                    [next[side], away],
                ],
                true,
            );
            add(
                [
                    [row.ridge, near],
                    [next[side], away],
                    [next.ridge, away],
                ],
                true,
            );
        }
        if (isFlat) continue;
        add(
            [
                [row.left, near],
                [row.right, near],
                [next.right, away],
            ],
            false,
        );
        add(
            [
                [row.left, near],
                [next.right, away],
                [next.left, away],
            ],
            false,
        );
    }
    const [first, last] = [spine[0], spine.at(-1)];
    if (look.mark && first && last) {
        // Over the fold, from a third of the way to shortly before the tip.
        const widest = rows.reduce((most, one, index) =>
            (widths[index] ?? 0) > (widths[rows.indexOf(most)] ?? 0) ? one : most,
        );
        const width = Math.max(...widths);
        const [start, end] = [0.3, 0.82].map((part) =>
            first
                .clone()
                .lerp(last, part)
                .addScaledVector(out, width * fold * 0.75 + 0.0015),
        ) as [THREE.Vector3, THREE.Vector3];
        const top = widest.ridge.clone().addScaledVector(out, 0.0015);
        for (const edge of [widest.left, widest.right]) {
            const beside = widest.ridge.clone().lerp(edge, 0.34).addScaledVector(out, 0.0015);
            add(
                [
                    [start, 0],
                    [beside, 0],
                    [top, 0],
                ],
                true,
                look.mark,
            );
            add(
                [
                    [beside, 0],
                    [end, 0],
                    [top, 0],
                ],
                true,
                look.mark,
            );
        }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    shape.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return shape;
}

/** From 0 to 1, always the same for the same number. */
export const scatter = (seed: number): number => {
    const hash = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return hash - Math.floor(hash);
};

/**
 * Colours for one feather of many, each a little lighter or darker than its neighbours. `shade` is how light its root is,
 * where the row before lies over it.
 */
export function lookLike(
    one: THREE.Color,
    seed: number,
    mark?: THREE.Color,
    shade = 0.74,
): FeatherLook {
    const shift = 0.91 + 0.18 * scatter(seed);
    return {
        root: one.clone().multiplyScalar(shift * shade),
        tip: one.clone().multiplyScalar(shift * 1.05),
        mark,
    };
}

/** Finds the surface of a shape from a spot inside of it. */
export function createSurface(shape: THREE.BufferGeometry, middle: THREE.Vector3) {
    const position = shape.getAttribute('position');
    const faces = Array.from({ length: position.count / 3 }, (_, face) =>
        [0, 1, 2].map((corner) =>
            new THREE.Vector3().fromBufferAttribute(position, face * 3 + corner),
        ),
    ) as [THREE.Vector3, THREE.Vector3, THREE.Vector3][];
    /** Where it is `towards` some side, `above` metres over it, and which way is out there. */
    return (towards: THREE.Vector3, above = 0): { at: THREE.Vector3; out: THREE.Vector3 } => {
        const out = towards.clone().normalize();
        const ray = new THREE.Ray(middle, out);
        const hit = new THREE.Vector3();
        for (const [a, b, c] of faces) {
            if (!ray.intersectTriangle(a, b, c, false, hit)) continue;
            // Between both, so that feathers on different faces lie alike.
            const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
            if (normal.dot(out) < 0) normal.negate();
            out.add(normal).normalize();
            return { at: hit.clone().addScaledVector(out, above), out };
        }
        throw new Error('Nothing on that side');
    };
}
