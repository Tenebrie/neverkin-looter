import * as THREE from 'three/webgpu';
import type { Crest } from './birdCrest.ts';
import type { Paint } from './loftShapes.ts';
import { ramp } from './loftShapes.ts';

// What sets one kind of bird person apart from the next.

/** What is drawn on a face. */
export type FaceMarkings =
    /** Shadow all around the eyes, under a thin brow. */
    | { kind: 'shadowed'; brow: THREE.Color }
    /** Streaks down from the eyes and behind the cheeks, and specks all over the crown and the neck. */
    | { kind: 'streaked'; streaks: THREE.Color }
    /** The crown comes down between the eyes and behind them, around a pale face with a dark edge. */
    | { kind: 'capped'; edge: THREE.Color };

/** Eyes with a white around a brown iris and with lashes, or those of a bird of prey. */
export type BirdEyes = 'lifelike' | 'raptor';

export interface Plumage {
    /** Of the face, the throat and the front. */
    pale: THREE.Color;
    /** Of the top of the head, the arms and the upper wings. */
    main: THREE.Color;
    /** Of the long feathers. */
    dark: THREE.Color;
    /** Of the feathered part of the legs. */
    thighs: THREE.Color;
    /** Of the bare part of the legs, and the toes. */
    legs: THREE.Color;
    hands: THREE.Color;
    beak: { root: THREE.Color; tip: THREE.Color };
    /** The skin around the eyes, and the eyes themselves. */
    lids: THREE.Color;
    iris: THREE.Color;
    /** What fills those of a raptor, for whoever has them instead, see `BirdEyes`. */
    raptorIris: THREE.Color;
    face: FaceMarkings;
    /** Of the crown, and of the feathers at the back of the head. */
    crown: THREE.Color;
    nape: THREE.Color;
    /** What the tail shimmers in, from its root to its end. */
    shimmer: readonly [THREE.Color, THREE.Color, THREE.Color];
    /** Whether small dark marks are strewn over the main colour. */
    isSpeckled?: boolean;
    crest: Crest;
    /** What else is on the head, and makes room for a hat. */
    jewel?: () => THREE.BufferGeometry[];
}

export type Three = readonly [number, number, number];
export const color = (hex: number) => new THREE.Color(hex);
export const CLAW = color(0x17151c);

/** Reused by every painter, which hands it back before the next call. */
const paint = new THREE.Color();

/** The same everywhere on a shape, darker where it looks down. */
export const paintIn =
    (one: THREE.Color, dark = 0.35): Paint =>
    (_corner, normal) =>
        paint.copy(one).multiplyScalar(1 - dark * ramp(normal.y, 0, -0.9));

/** Dark in places that look random, and are always the same. */
export const isMarked = ({ x, y, z }: THREE.Vector3) => {
    const at = Math.sin(x * 157.3 + y * 291.7 + z * 113.9) * 43758.5;
    return at - Math.floor(at) > 0.78;
};
