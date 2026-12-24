import * as THREE from 'three/webgpu';
import { paintPlain } from '../garments/garmentShapes.ts';
import type { Paint } from '../loftShapes.ts';
import { createLoft, paintShape } from '../loftShapes.ts';

/** What weapons are made of. They are held with the grip at the origin, and the point along x. */

export interface WeaponShape {
    /** Painted, and lit by the light around it. */
    body: THREE.BufferGeometry;
    /** Shines by itself. */
    shine?: THREE.BufferGeometry;
    /**
     * What it is a hand of, such as cards, from the first to the last. They spread around the grip as it
     * is used, over an `angle` in radians.
     */
    fan?: { cards: readonly Omit<WeaponShape, 'fan'>[]; angle: number };
}

const paint = new THREE.Color();
/** Steel, brighter along the edge below and where it looks up. */
export const paintSteel =
    (steel: THREE.Color): Paint =>
    (corner, normal) =>
        paint.copy(steel).multiplyScalar(0.8 + 0.3 * normal.y + (corner.y < -0.02 ? 0.35 : 0));

/** A round rod from one place to the next, by how far along x and how thick. */
export const createRod = (
    points: readonly (readonly [x: number, radius: number])[],
    one: THREE.Color,
    sides = 6,
) =>
    paintShape(
        createLoft(
            points.map(([x, radius]) => ({ at: [x, 0, 0], size: [radius, radius] })),
            { sides, start: 0, end: 0 },
        ),
        paintPlain(one),
    );

/** A flat blade with its edge below, through the given places: how far along, and from where to where up. */
export const createPlate = (
    outline: readonly (readonly [x: number, below: number, above: number])[],
    thick: number,
    steel: THREE.Color,
) =>
    paintShape(
        createLoft(
            outline.map(([x, below, above]) => ({
                at: [x, (below + above) / 2, 0],
                size: [(above - below) / 2, thick],
            })),
            // A flat back, and an edge below.
            { angles: [0.35, Math.PI, Math.PI * 2 - 0.35], start: 0, end: 0 },
        ),
        paintSteel(steel),
    );

/** A bent bar through the given places, all in the plane of the blade, such as a guard around the fingers. */
export const createBar = (
    places: readonly (readonly [x: number, y: number])[],
    radius: number,
    one: THREE.Color,
) =>
    paintShape(
        createLoft(
            places.map(([x, y]) => ({ at: [x, y, 0], size: [radius, radius] })),
            { up: [0, 0, 1], sides: 4, start: 0, end: 0 },
        ),
        paintPlain(one),
    );
