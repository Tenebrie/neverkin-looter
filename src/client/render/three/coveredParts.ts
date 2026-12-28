import * as THREE from 'three/webgpu';
import type { ClothSpec } from './cloth.ts';
import type { Paint } from './loftShapes.ts';
import { ramp } from './loftShapes.ts';

// What clothes cover of the body under them, found out from their shapes. Feathers grow only where nothing does, as
// they would come through, and the body is slim there.

/** What is worn on one part of a body: what is painted on it, and what lies around it. */
export interface Worn {
    covers: readonly (Paint | ((...args: Parameters<Paint>) => THREE.Color | undefined))[];
    shapes: readonly THREE.BufferGeometry[];
    /** Under cloth that hangs around it, it is covered from here up. */
    hem: number;
}

/** How finely clothes are looked at: around a part, and along it, in metres. */
const CELLS = { around: 24, high: 0.015 };
/** Feathers may begin this far under a hem, as nobody sees their roots. */
const UNDER_HEM = 0.05;
/** How far below a hem a body is as full as its feathers have it. */
const FILLS = 0.05;

const [corner, normal, middle] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

/** The lowest that cloth hangs around the legs, or Infinity without any. */
export function findHem(cloth: readonly ClothSpec[], draped: readonly THREE.Vector3[]): number {
    const hems = cloth.map(({ rows, hem, from, to }) => {
        const longest = Math.max(
            ...Array.from({ length: 13 }, (_, at) => hem?.(from + ((to - from) * at) / 12) ?? 0),
        );
        return (rows.at(-1)?.y ?? Infinity) - longest;
    });
    return Math.min(...hems, ...draped.map(({ y }) => y));
}

const getCell = ({ x, y, z }: THREE.Vector3) => {
    const around = Math.floor((Math.atan2(z, x) / Math.PI / 2 + 1) * CELLS.around) % CELLS.around;
    return around + CELLS.around * Math.round(y / CELLS.high + 1000);
};

/** How far out shapes reach, all around and along a part. */
function measureReach(shapes: readonly THREE.BufferGeometry[]): Map<number, number> {
    const reach = new Map<number, number>();
    const [a, b, c, at] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
    ];
    for (const shape of shapes) {
        const position = shape.getAttribute('position');
        const order = shape.getIndex();
        const count = order?.count ?? position.count;
        for (let first = 0; first + 2 < count; first += 3) {
            for (const [index, one] of [a, b, c].entries())
                one.fromBufferAttribute(position, order?.getX(first + index) ?? first + index);
            const far = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
            const parts = Math.max(1, Math.ceil(far / (CELLS.high * 0.7)));
            for (let i = 0; i <= parts; i++)
                for (let j = 0; i + j <= parts; j++) {
                    at.copy(a).multiplyScalar((parts - i - j) / parts);
                    at.addScaledVector(b, i / parts).addScaledVector(c, j / parts);
                    const cell = getCell(at);
                    reach.set(cell, Math.max(reach.get(cell) ?? 0, Math.hypot(at.x, at.z)));
                }
        }
    }
    return reach;
}

/** Runs through the corners of a shape, with what a `Paint` is given for each. */
function visitCorners(shape: THREE.BufferGeometry, visit: (index: number) => void): void {
    const position = shape.getAttribute('position');
    for (let index = 0; index < position.count; index++) {
        const first = index - (index % 3);
        middle.set(0, 0, 0);
        for (const one of [first, first + 1, first + 2])
            middle.add(corner.fromBufferAttribute(position, one));
        middle.divideScalar(3);
        corner.fromBufferAttribute(position, index);
        normal.set(corner.x, 0, corner.z).normalize();
        visit(index);
    }
}

/** The feathers that can be seen, all of them. */
export function showFeathers(
    feathers: readonly THREE.BufferGeometry[],
    { covers, shapes, hem }: Worn,
): readonly THREE.BufferGeometry[] {
    if (covers.length === 0 && shapes.length === 0 && hem === Infinity) return feathers;
    const reach = measureReach(shapes);
    return feathers.filter((feather) => {
        let [isCovered, top] = [false, -Infinity];
        visitCorners(feather, () => {
            top = Math.max(top, corner.y);
            isCovered ||= (reach.get(getCell(corner)) ?? 0) > Math.hypot(corner.x, corner.z);
            isCovered ||= covers.some((cover) => cover(corner, normal, middle) !== undefined);
        });
        return !isCovered && top < hem + UNDER_HEM;
    });
}

/** A limb that is slim under clothes, and full where its feathers show. Both have the same corners. */
export function fillLimb(
    slim: THREE.BufferGeometry,
    full: THREE.BufferGeometry,
    { covers, shapes, hem }: Worn,
): THREE.BufferGeometry {
    const shape = slim.clone();
    const [position, fuller] = [shape.getAttribute('position'), full.getAttribute('position')];
    const reach = measureReach(shapes);
    const to = new THREE.Vector3();
    visitCorners(full, (index) => {
        const isCovered =
            (reach.get(getCell(corner)) ?? 0) > 0 ||
            covers.some((cover) => cover(corner, normal, middle) !== undefined);
        const part = isCovered ? 0 : hem === Infinity ? 1 : ramp(hem - corner.y, 0, FILLS);
        to.fromBufferAttribute(fuller, index);
        corner.fromBufferAttribute(position, index).lerp(to, part);
        position.setXYZ(index, corner.x, corner.y, corner.z);
    });
    shape.computeVertexNormals();
    return shape;
}
