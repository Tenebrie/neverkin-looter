import * as THREE from 'three/webgpu';
import type { Paint, Ring } from '../loftShapes.ts';
import { createLoft, createUpright, mute, ramp } from '../loftShapes.ts';
import { finishShape } from './dockRig.ts';
import type { Place } from './monsterShapes.ts';

// What those who live on the sunken liner have in common: the colours and the cloth of an evening on board. The floor there
// is dark, and one looks down on them, so whatever faces up is the palest part of everything.

const paint = new THREE.Color();

/** "Black" evening clothes. Real black would be lost against the floor, so it is a slate blue. */
export const SLATE = mute(0x3d4b63, 1, 1);
export const SLATE_LIT = mute(0x8196b6, 1, 1);
export const LINEN = mute(0xf6f0e2, 1, 1);
export const SILVER = mute(0xb4c2d0, 1, 1);
export const SILVER_LIT = mute(0xd2dde7, 1, 1);
export const BRASS = mute(0xe2b456, 1, 1);
export const INK = new THREE.Color(0x15151d);

/** One colour that gets paler where it faces up, and darker where it faces down. */
export const litFromAbove =
    (color: THREE.Color, lit: THREE.Color, dark = 0.4): Paint =>
    (_corner, normal) =>
        paint
            .copy(color)
            .lerp(lit, ramp(normal.y, 0.1, 0.9))
            .multiplyScalar(1 - dark * ramp(normal.y, 0.05, -0.9));

export const paintSlate = litFromAbove(SLATE, SLATE_LIT);

/** A limb along +x with open ends, for bones that are aimed: how far along, how thick, and how wide if that differs. */
export const along = (
    rings: readonly (readonly [x: number, thick: number, wide?: number])[],
    sides = 5,
): THREE.BufferGeometry =>
    createLoft(
        rings.map(([x, thick, wide = thick]) => ({ at: [x, 0, 0], size: [thick, wide] })),
        { sides },
    );

/** A polished evening shoe on the end of a leg, with its ankle at the origin, so far above the ground. */
export function createEveningShoe(ankle: number, length: number): THREE.BufferGeometry {
    const wide = length * 0.2;
    const rings: Ring[] = [
        {
            at: [-length * 0.24, -ankle * 0.4, 0],
            size: [ankle * 0.5, wide * 0.75],
            below: ankle * 0.6,
        },
        { at: [length * 0.08, -ankle * 0.35, 0], size: [ankle * 0.55, wide], below: ankle * 0.65 },
        {
            at: [length * 0.45, -ankle * 0.65, 0],
            size: [ankle * 0.35, wide * 1.05],
            below: ankle * 0.35,
        },
        {
            at: [length * 0.74, -ankle * 0.75, 0],
            size: [ankle * 0.2, wide * 0.55],
            below: ankle * 0.25,
        },
    ];
    return createLoft(rings, { sides: 5, start: 0, end: 0.01 });
}

/** A cup of tea on a saucer, standing on y = 0. */
export function createCup(size: number): THREE.BufferGeometry[] {
    const tea = mute(0xa8622a, 1, 1);
    // Of its saucer only what is seen from above.
    const saucer = createUpright(
        [
            [0, 0, size * 0.55, size * 0.55, size * 0.55],
            [size * 0.16, 0, size, size, size],
        ],
        6,
        { end: -size * 0.05 },
    );
    const cup = createUpright(
        [
            [size * 0.12, 0, size * 0.4, size * 0.4, size * 0.4],
            [size * 1.05, 0, size * 0.68, size * 0.68, size * 0.68],
        ],
        6,
        { end: -size * 0.12 },
    );
    const china = litFromAbove(LINEN, LINEN, 0.25);
    return [
        finishShape(saucer, china),
        finishShape(cup, (corner, normal, middle) =>
            middle.y > size * 0.9 && normal.y > 0.6
                ? paint.copy(tea)
                : china(corner, normal, middle),
        ),
    ];
}

/** An almond that lies on a face, such as an eye: where its middle is, which way it looks, how long and how high. */
export function createAlmond(long: number, high: number, thick: number): THREE.BufferGeometry {
    // Along z, and flat towards +x.
    return createLoft(
        [
            { at: [0, 0, -long * 0.22], size: [thick, high] },
            { at: [0, 0, long * 0.2], size: [thick, high * 0.85] },
        ],
        { up: [1, 0, 0], sides: 4, start: long * 0.28, end: long * 0.3 },
    );
}

/** A branch of coral that bends once, with a twig where it does, and thick pale tips. */
export function createCoralBranch(
    from: Place,
    bend: Place,
    tip: Place,
    thick: number,
    twig?: Place,
): THREE.BufferGeometry[] {
    const branch = (points: readonly Place[], size: number) =>
        createLoft(
            points.map((at, index) => {
                // Thinner on the way, and a knob at the end.
                const part = index === 0 ? 1 : index === points.length - 1 ? 1.12 : 0.8;
                return { at, size: [size * part, size * part] };
            }),
            // Any direction does, as long as no branch runs along it.
            { up: [0.31, 0.17, 0.93], sides: 4, end: size * 0.5 },
        );
    return [branch([from, bend, tip], thick), ...(twig ? [branch([bend, twig], thick * 0.8)] : [])];
}
