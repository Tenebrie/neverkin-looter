import * as THREE from 'three/webgpu';
import type { ClothSpec } from './cloth.ts';
import { placeAroundWaist, WAIST_RINGS } from './deerSurface.ts';
import type { Reach } from './fitGarment.ts';
import { createFit, fitGarment, reachAt, USUAL } from './fitGarment.ts';
import { mergeShapes, ramp } from './loftShapes.ts';
import type { PersonBuild } from './personBuild.ts';
import type { Cover, Garment, GarmentSlot, PersonPart } from './personShapes.ts';
import { settleCape } from './personShapes.ts';

/** From the bottom layer to the top one. She has no legs to dress, but hooves and a back. */
const LAYERS: readonly GarmentSlot[] = ['torso', 'waist', 'hands', 'back'];

/** Moves a point of a garment, which is cut for a person, to where it is on her, or back again. */
type Fit = (point: THREE.Vector3) => THREE.Vector3;

/** Where the wrist is on a person's lower arm, and on hers, with the elbow as far from it. */
const [WRIST, HER_WRIST] = [0.125, 0.16];
const ALONG_ARM = HER_WRIST / WRIST;
/** Her hands are as large as a person's, on longer arms. */
const ALONG_HAND = 0.8;
/** How much higher her shoulders are above her waist than a person's above the hips. */
const LIFT = 0.09;
/** Where the waist that grows out of the deer ends, and her chest goes on. */
const WAIST_TOP = Math.max(...WAIST_RINGS.map(([y]) => y));
/** What is worn over her waist turns with her chest, so its flat sides need room to pass corners. */
const LOOSE = 1.08;

const scaleSides =
    (ahead: number, aside: number, lift = 0): Fit =>
    (point) =>
        point.set(point.x * ahead, point.y + lift, point.z * aside);

type FitBothWays = readonly [there: Fit, back: Fit];
const UPPER_ARM: FitBothWays = [
    (point) => point.set(point.x * 1.1, point.y * ALONG_ARM, point.z * 1.1),
    (point) => point.set(point.x / 1.1, point.y / ALONG_ARM, point.z / 1.1),
];
const LOWER_ARM: FitBothWays = [
    ({ y, ...rest }) =>
        new THREE.Vector3(
            rest.x * 1.04,
            y < WRIST ? y * ALONG_ARM : HER_WRIST + (y - WRIST) * ALONG_HAND,
            rest.z * 1.04,
        ),
    ({ y, ...rest }) =>
        new THREE.Vector3(
            rest.x / 1.04,
            y < HER_WRIST ? y / ALONG_ARM : WRIST + (y - HER_WRIST) / ALONG_HAND,
            rest.z / 1.04,
        ),
];

/** For each part of a person that she has as well: from there to her, and back. */
const FITS: Partial<Record<PersonPart, FitBothWays>> = {
    chest: [
        scaleSides(1.07, 1.1, LIFT),
        (point) => point.set(point.x / 1.07, point.y - LIFT, point.z / 1.1),
    ],
    hips: [
        scaleSides(1.17, 1.17, LIFT),
        (point) => point.set(point.x / 1.17, point.y - LIFT, point.z / 1.17),
    ],
    upperArm: UPPER_ARM,
    leftUpperArm: UPPER_ARM,
    rightUpperArm: UPPER_ARM,
    lowerArm: LOWER_ARM,
    leftLowerArm: LOWER_ARM,
    rightLowerArm: LOWER_ARM,
};

/**
 * Her waist widens into the deer, where a person's goes on down to the hips. What is worn there moves out
 * by as much as she is wider, so that it stays as far from her as it is from a person.
 */
function createWaistFit([there, back]: readonly [Fit, Fit]): Fit {
    const at = new THREE.Vector3();
    /** How far a person's body reaches this way at her height `y`, on her. */
    const reachOfPerson = (y: number, axis: 'x' | 'z', reach: keyof Reach) => {
        const usual = reachAt(USUAL, back(at.set(0, y, 0)).y)[reach];
        return Math.abs(there(at.set(axis === 'x' ? usual : 0, 0, axis === 'z' ? usual : 0))[axis]);
    };
    return (point) => {
        const { x, y, z } = point;
        // Above that, `FITS` is all it takes.
        const part = ramp(y, WAIST_TOP + 0.04, WAIST_TOP - 0.02);
        if (part === 0) return point;
        const hers = reachAt(WAIST_RINGS, y);
        const isAhead = x > 0;
        const ahead = reachOfPerson(y, 'x', isAhead ? 'front' : 'back');
        const aside = reachOfPerson(y, 'z', 'side');
        const more = {
            x: part * Math.max(0, hers[isAhead ? 'front' : 'back'] * LOOSE - ahead),
            z: part * Math.max(0, hers.side * LOOSE - aside),
        };
        const away = Math.max(1, Math.hypot(x / ahead, z / aside));
        return point.set(x + (x / ahead / away) * more.x, y, z + (z / aside / away) * more.z);
    };
}

function fitShape(shape: THREE.BufferGeometry, fit: Fit | undefined): THREE.BufferGeometry {
    const fitted = shape.clone();
    if (!fit) return fitted;
    const position = fitted.getAttribute('position');
    const point = new THREE.Vector3();
    for (let index = 0; index < position.count; index++) {
        const { x, y, z } = fit(point.fromBufferAttribute(position, index));
        position.setXYZ(index, x, y, z);
    }
    fitted.computeVertexNormals();
    return fitted;
}

/**
 * One of her bare parts on someone of another build. Their garments move out as much as their body does,
 * so whatever fits her fits them.
 */
export function reshapePart(
    part: 'chest' | 'hips',
    shape: THREE.BufferGeometry,
    build: PersonBuild,
): THREE.BufferGeometry {
    const [there, back] = FITS[part] ?? [];
    const fit = createFit(build);
    if (!there || !back) return shape;
    const reshaped = fitShape(shape, (point) => there(fit(back(point))));
    // Both halves of a quad keep the same one, so that it still reads as one flat face.
    return reshaped.setAttribute('normal', shape.getAttribute('normal').clone());
}

/** Paints what garments cover over her own colours, face by face. */
function coverShape(
    own: THREE.BufferGeometry,
    covers: readonly Cover[],
    back: Fit,
): THREE.BufferGeometry {
    const covered = own.clone();
    const position = covered.getAttribute('position');
    const normals = covered.getAttribute('normal');
    const colors = covered.getAttribute('color');
    const normal = new THREE.Vector3();
    for (let face = 0; face < position.count; face += 3) {
        const corners = [0, 1, 2].map((corner) =>
            back(new THREE.Vector3().fromBufferAttribute(position, face + corner)).clone(),
        );
        const middle = corners
            .reduce((sum, corner) => sum.add(corner), new THREE.Vector3())
            .divideScalar(3);
        normal.fromBufferAttribute(normals, face);
        corners.forEach((corner, index) => {
            for (const cover of covers) {
                const color = cover(corner, normal, middle);
                if (!color) continue;
                colors.setXYZ(face + index, color.r, color.g, color.b);
                return;
            }
        });
    }
    return covered;
}

/** One of her parts with everything worn on it, and what of that shines. */
export interface DressedPart {
    shape: THREE.BufferGeometry;
    shine: THREE.BufferGeometry | undefined;
}

/**
 * Dresses one of her parts. `own` is its bare shape, if it has one, and `place` the slot whose
 * garments go on it, for those that she has twice, such as her front and hind hooves.
 */
export function dressPart(
    part: PersonPart,
    own: THREE.BufferGeometry | undefined,
    garments: readonly Garment[],
    build: PersonBuild,
    place?: string,
): DressedPart | undefined {
    const worn = place
        ? garments.filter((garment) => garment.place === place)
        : LAYERS.flatMap((slot) => garments.filter((garment) => garment.slot === slot));
    const isTorso = part === 'chest' || part === 'hips';
    const layers = isTorso ? worn.map((one) => settleCape(fitGarment(one, build), true)) : worn;
    const fits = FITS[part];
    const [there, back] = fits ?? [];
    const widen = isTorso && fits ? createWaistFit(fits) : undefined;
    const fitWorn: Fit | undefined = there && widen ? (point) => widen(there(point)) : there;
    const covers = layers.flatMap(({ cover }) => cover?.[part] ?? []).reverse();
    const fitAll = (shapes: readonly THREE.BufferGeometry[]) =>
        shapes.map((shape) => fitShape(shape, fitWorn));
    const added = fitAll(layers.flatMap(({ add }) => add?.[part] ?? []));
    const shining = fitAll(layers.flatMap(({ shine }) => shine?.[part] ?? []));
    const base = own && (covers.length > 0 && back ? coverShape(own, covers, back) : own.clone());
    const shapes = [...(base ? [base] : []), ...added];
    if (shapes.length === 0) return undefined;
    return {
        shape: mergeShapes(shapes),
        shine: shining.length > 0 ? mergeShapes(shining) : undefined,
    };
}

/** What hangs loose, laid over the deer. */
export const getDeerCloth = (garments: readonly Garment[]): ClothSpec[] =>
    garments
        .filter(({ slot }) => LAYERS.includes(slot))
        .flatMap(({ cloth }) => cloth ?? [])
        .map((spec) => ({
            place: placeAroundWaist,
            ...spec,
            stiffness: Math.max(1.6, spec.stiffness ?? 1),
        }));
