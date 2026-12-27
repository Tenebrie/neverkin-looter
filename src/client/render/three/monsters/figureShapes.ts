import * as THREE from 'three/webgpu';
import type { Paint, Ring } from '../loftShapes.ts';
import { createLoft, mute, ramp } from '../loftShapes.ts';
import { finishShape } from './dockRig.ts';

// What the display figures of a mall have in common: their plastic, their bare joints and their bags.

const paint = new THREE.Color();
const PLASTIC = mute(0xe9dcc4, 1, 0.98);
export const GRIME = mute(0x8d8a72, 0.8, 0.95);
export const JOINT = new THREE.Color(0x1d1c20);

/** The plastic of a display figure: darker where it looks down, and grimy towards the hem, where the water stood. */
const createPlastic =
    (color: THREE.Color): Paint =>
    (_corner, normal) =>
        paint
            .copy(color)
            .lerp(GRIME, 0.35 * ramp(normal.y, 0.2, -1))
            .multiplyScalar(1 - 0.3 * ramp(normal.y, 0, -0.9));
export const plastic = createPlastic(PLASTIC);
/** The dull rose of those that never move, see `SKIN` in `scripts/wetfieldProps.py`. */
export const dullPlastic = createPlastic(new THREE.Color(0x9c8f8f));

export const plain =
    (color: THREE.Color, dark = 0.3): Paint =>
    (_corner, normal) =>
        paint.copy(color).multiplyScalar(1 - dark * ramp(normal.y, 0.1, -0.9));

/** Corners of a box as a ring of a loft, a little off square so that it looks filled. */
const BOX = [0.66, Math.PI - 0.66, Math.PI + 0.66, -0.66] as const;

/** Rings straight down an arm: how far down, and how thick. */
export const down = (
    rings: readonly (readonly [y: number, thick: number, wide?: number])[],
): Ring[] => rings.map(([y, thick, wide = thick]) => ({ at: [0, y, 0], size: [thick, wide] }));

/** A bag that hangs from the origin by two handles. */
export function createBag(
    {
        top,
        height,
        depth,
        width,
        slack,
    }: Readonly<Record<'top' | 'height' | 'depth' | 'width' | 'slack', number>>,
    body: Paint,
    strap: Paint,
): THREE.BufferGeometry[] {
    const sack = createLoft(
        [
            { at: [0, -top - height, 0], size: [depth * 1.15, width * 1.1] },
            { at: [0, -top - height * 0.35, 0], size: [depth * 1.05, width * 1.04] },
            { at: [0, -top, 0], size: [depth * slack, width] },
        ],
        { up: [0, 0, 1], angles: BOX, start: 0, end: -0.02 },
    );
    const handles = [-1, 1].map((side) =>
        createLoft(
            [
                { at: [-width * 0.42, -top - 0.03, side * depth * 0.6], size: [0.008, 0.013] },
                { at: [-width * 0.2, -top * 0.3, side * 0.012], size: [0.008, 0.013] },
                { at: [0, 0.03, 0], size: [0.008, 0.013] },
                { at: [width * 0.2, -top * 0.3, side * 0.012], size: [0.008, 0.013] },
                { at: [width * 0.42, -top - 0.03, side * depth * 0.6], size: [0.008, 0.013] },
            ],
            { up: [0, 0, 1], sides: 3 },
        ),
    );
    return [finishShape(sack, body), ...handles.map((handle) => finishShape(handle, strap))];
}
