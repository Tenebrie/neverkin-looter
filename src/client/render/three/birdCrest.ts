import * as THREE from 'three/webgpu';
import type { FeatherLook } from './birdFeathers.ts';
import { createFeather, lookLike } from './birdFeathers.ts';
import type { Three } from './birdPlumage.ts';
import { ramp } from './loftShapes.ts';
import { createMovingPieces } from './movingPieces.ts';
import type { Growth } from './personShapes.ts';
import { HAIR_ROOT } from './personModel.ts';
import { createSpring } from './spring.ts';

// The crest of a bird person, which says how she feels: half up while she looks around, all the way up in a fight or when
// she is hit, and flat along her neck in a run or a dodge.

/** One feather of it. All angles are in radians, and up from straight back. */
export interface CrestFeather {
    /** From the middle of the head. */
    root: Three;
    /** How steep it is while the crest is flat, and while it is all the way up. */
    flat: number;
    raised: number;
    /** How far it points to the right, and how much further it falls to that side as it rises. */
    aside: number;
    splay: number;
    long: number;
    wide: number;
    /** How far its tip curves up, or down if negative, in metres. */
    curve: number;
    /** Where it is widest, as a part of its length. */
    widest: number;
    look: FeatherLook;
}

export interface Crest {
    feathers: readonly CrestFeather[];
    /** What of it hangs out behind under a hat that has no room for it. */
    tucked: readonly CrestFeather[];
}

/** How far up it is, from 0 to 1. */
const UP = { calm: 0.42, running: 0.04, fighting: 1, hit: 1.25 };
/** For how long after a move or a hit she stays wary, in seconds. */
const WARY = 2.6;
/** Between two moments in which she raises it for no reason at all, in seconds, how long those last, and how far it goes. */
const WHIM = { every: 9, lasts: 1.3, up: 0.36 };
/** In a dodge she is faster than she can run, in metres per second. */
const FASTER = { from: 8, to: 10 };

const mirrored = (one: CrestFeather): CrestFeather[] =>
    one.root[2] === 0 && one.aside === 0 && one.splay === 0
        ? [one]
        : [
              one,
              {
                  ...one,
                  root: [one.root[0], one.root[1], -one.root[2]],
                  aside: -one.aside,
                  splay: -one.splay,
              },
          ];

/** Straight back from its root, with its upper side up. */
function createCrestFeather({ long, wide, curve, widest, look }: CrestFeather) {
    const at = (part: number) => new THREE.Vector3(-long * part, curve * part * part, 0);
    const band = look.band?.from;
    // One more place where its colour changes, so that the edge is a line.
    const stops = [0, widest * 0.55, widest, ...(band && band > widest ? [band] : []), 1];
    const getWidth = (part: number) =>
        part <= widest
            ? wide * (0.16 + 0.84 * (part / widest) ** 2.2)
            : wide * Math.sqrt(Math.max(0, 1 - ((part - widest) / (1 - widest)) ** 1.6));
    return createFeather({
        spine: stops.map(at),
        widths: stops.map(getWidth),
        out: new THREE.Vector3(0, 1, 0),
        look,
    });
}

const [turn, part] = [new THREE.Quaternion(), new THREE.Quaternion()];
const [AHEAD, ABOVE, ASIDE] = [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, 0, 1),
];
const root = new THREE.Vector3();
const WHOLE = new THREE.Vector3(1, 1, 1);

function placeFeather(place: THREE.Matrix4, one: CrestFeather, up: number, sway: number): void {
    turn.setFromAxisAngle(ABOVE, one.aside + sway)
        .multiply(part.setFromAxisAngle(AHEAD, one.splay * up))
        .multiply(part.setFromAxisAngle(ASIDE, -(one.flat + (one.raised - one.flat) * up)));
    place.compose(root.set(...one.root), turn, WHOLE);
}

/** What hangs out from under a hat, from where hair grows. */
export const createTucked = ({ tucked }: Crest): THREE.BufferGeometry[] =>
    tucked.map((one) => {
        const place = new THREE.Matrix4();
        placeFeather(place, one, 0, 0);
        const [x, y, z] = HAIR_ROOT;
        return createCrestFeather(one).applyMatrix4(place).translate(-x, -y, -z);
    });

/** Grows a crest on a head, and returns what moves it. */
export function growCrest(
    { feathers }: Crest,
    head: THREE.Object3D,
    material: THREE.Material,
): (now: Growth) => void {
    const crest = createMovingPieces(
        feathers.map((one, place) => ({ shape: createCrestFeather(one), place })),
        feathers.length,
        0.6,
        material,
    );
    crest.mesh.name = 'crest';
    head.add(crest.mesh);
    // Its first feathers go ahead, and the others follow.
    const springs = [createSpring(2.7, 0.42, 1.5), createSpring(1.8, 0.5, 1.5)] as const;
    let wary = 0;
    for (const spring of springs) spring.value = UP.calm;
    return ({ clock, step, pace, ahead, aside, flash, isActing }) => {
        const speed = Math.hypot(ahead, aside);
        const isDodging = speed > FASTER.from;
        if (flash > 0.3) wary = WARY;
        else if (isActing && !isDodging) wary = Math.max(wary, WARY * 0.75);
        else wary = Math.max(0, wary - step);
        const tense = ramp(wary, 0, WARY * 0.6);
        const since = (clock + WHIM.every * 0.6) % WHIM.every;
        const whim =
            WHIM.up * ramp(since, 0, 0.25) * (1 - ramp(since, WHIM.lasts, WHIM.lasts + 0.8));
        const calm = UP.calm + whim + Math.sin(clock * 1.1) * 0.05;
        // The wind of a run holds down whatever she feels.
        const wind = ramp(pace, 0.25, 0.9);
        const loose = calm + (UP.fighting - calm) * tense;
        const blown = UP.running + (UP.fighting * 0.62 - UP.running) * tense;
        const flat = ramp(speed, FASTER.from, FASTER.to);
        const wanted =
            (loose + (blown - loose) * wind) * (1 - flat) + (UP.hit - UP.fighting) * 2 * flash;
        const [first, last] = springs.map((spring) => spring.update(wanted, 0, step)) as [
            number,
            number,
        ];
        // Nobody sees it under a hat.
        if (!head.visible) return;
        for (const [index, one] of feathers.entries()) {
            const place = crest.places[index];
            if (!place) continue;
            const late = index / Math.max(1, feathers.length - 1);
            const flutter = Math.sin(clock * (1.7 + 9 * pace) + index * 1.9);
            const up = first + (last - first) * late + flutter * (0.018 + 0.03 * pace);
            placeFeather(place, one, Math.max(-0.08, up), flutter * (0.012 + 0.02 * pace));
        }
        crest.write();
    };
}

/** A secretary bird's: long black quills with a broad end, loose, as if she had put them behind her ear. */
export function createQuills(dark: THREE.Color, pale: THREE.Color): Crest {
    const quill = (
        seed: number,
        at: Three,
        [flat, raised]: readonly [number, number],
        aside: number,
        long: number,
    ): CrestFeather => ({
        ...{ root: at, flat, raised, aside, splay: aside * 0.7, long, wide: 0.026 },
        ...{ curve: -0.05 * long, widest: 0.74, look: lookLike(dark, seed) },
    });
    const right = [
        quill(1, [-0.05, 0.108, 0.018], [-0.12, 1.32], 0.16, 0.25),
        quill(2, [-0.068, 0.098, 0.044], [-0.22, 0.98], 0.42, 0.31),
        quill(3, [-0.09, 0.085, 0.022], [-0.36, 0.72], 0.14, 0.36),
        quill(4, [-0.09, 0.062, 0.062], [-0.42, 0.46], 0.5, 0.33),
        quill(5, [-0.108, 0.05, 0.03], [-0.6, 0.2], 0.2, 0.37),
        quill(6, [-0.105, 0.02, 0.06], [-0.76, -0.08], 0.44, 0.31),
        quill(7, [-0.112, 0.005, 0.02], [-0.95, -0.34], 0.12, 0.33),
    ];
    // Short tufts of the crown that rise along with them.
    const tufts = (
        [
            [0.045, 0.098, 0.0],
            [0.022, 0.11, 0.026],
            [-0.005, 0.116, 0.0],
            [-0.022, 0.108, 0.042],
            [-0.045, 0.104, 0.062],
            [-0.068, 0.08, 0.078],
        ] as const
    ).flatMap(([x, y, z], index) =>
        mirrored({
            ...{ root: [x, y - 0.004, z], flat: 0.05 - index * 0.05, raised: 0.95 - index * 0.06 },
            ...{ aside: z * 5, splay: z * 5, long: 0.075, wide: 0.0135, curve: 0.008, widest: 0.4 },
            look: lookLike(pale, 70 + index),
        }),
    );
    // Not quite the same on both sides, or else it would be a crown.
    const feathers = right.flatMap(mirrored).map((one, index) => ({
        ...one,
        long: one.long * (1 + 0.09 * Math.sin(index * 2.7)),
        raised: one.raised + 0.09 * Math.sin(index * 4.1),
    }));
    feathers.push(...tufts);
    const tucked = [
        quill(8, [-0.108, 0.0, 0.03], [-0.74, 0], 0.14, 0.34),
        quill(9, [-0.1, -0.01, 0.068], [-0.84, 0], 0.4, 0.31),
        quill(10, [-0.108, -0.02, 0.0], [-0.98, 0], 0, 0.36),
    ].flatMap(mirrored);
    return { feathers, tucked };
}

/** A hoopoe's: a fan that opens over the middle of her head like a hand of cards, with dark tips. */
export function createFan(one: THREE.Color, dark: THREE.Color): Crest {
    const card = (seed: number, at: Three, more: Partial<CrestFeather>): CrestFeather => ({
        ...{ root: at, flat: 0, raised: 0, aside: 0, splay: 0, long: 0.2, wide: 0.027 },
        ...{ curve: 0.012, widest: 0.68, look: { ...lookLike(one, seed) } },
        ...more,
    });
    const count = 9;
    const feathers = Array.from({ length: count }, (_, index) => {
        const along = index / (count - 1);
        // Back over the crown, from behind the brow to the nape.
        const angle = 0.75 + along * 1.75;
        const at: Three = [
            -0.012 + Math.cos(angle) * 0.098,
            0.012 + Math.sin(angle) * 0.103,
            (index % 2 ? 1 : -1) * 0.009,
        ];
        const side = index % 2 ? 1 : -1;
        const made = card(index + 20, at, {
            flat: 0.3 - along * 0.95,
            raised: 1.72 - along * 1.62,
            aside: side * 0.07,
            splay: side * 0.2,
            long: 0.15 + 0.1 * Math.sin((0.15 + along * 0.72) * Math.PI),
        });
        return { ...made, look: { ...made.look, band: { from: 0.8, end: dark } } };
    });
    const tucked = [0.028, 0.0].flatMap((z, index) =>
        mirrored({
            ...card(40 + index, [-0.108, -0.004 - index * 0.02, z], { flat: -0.7 - index * 0.22 }),
            ...{ aside: z * 7, long: 0.24, look: feathers[index]!.look },
        }),
    );
    return { feathers, tucked };
}

/** A sleek one: a cap that ends in a few long plumes, thin as ribbons, that trail behind her. */
export function createPlumes(cap: THREE.Color, pale: THREE.Color): Crest {
    const plume = (
        seed: number,
        at: Three,
        [flat, raised]: readonly [number, number],
        aside: number,
        [long, wide]: readonly [number, number],
        curve: number,
    ): CrestFeather => ({
        ...{ root: at, flat, raised, aside, splay: aside * 0.5, long, wide, curve },
        ...{ widest: 0.4, look: { ...lookLike(cap, seed), band: { from: 0.72, end: pale } } },
    });
    const feathers = [
        // The end of the cap, short and broad.
        plume(50, [-0.03, 0.114, 0.0], [0.02, 0.62], 0, [0.14, 0.026], 0.012),
        plume(51, [-0.05, 0.104, 0.036], [-0.12, 0.5], 0.14, [0.14, 0.026], 0.012),
        plume(52, [-0.075, 0.098, 0.0], [-0.2, 0.44], 0, [0.2, 0.026], 0.02),
        plume(53, [-0.085, 0.076, 0.045], [-0.34, 0.24], 0.16, [0.17, 0.025], 0.02),
        // What trails.
        plume(54, [-0.1, 0.084, 0.01], [-0.3, 0.5], 0.05, [0.42, 0.019], 0.1),
        plume(55, [-0.106, 0.068, 0.03], [-0.46, 0.22], 0.14, [0.36, 0.018], 0.1),
        plume(56, [-0.11, 0.048, 0.016], [-0.62, -0.04], 0.08, [0.31, 0.017], 0.08),
    ].flatMap(mirrored);
    const tucked = [
        plume(57, [-0.106, 0.0, 0.014], [-0.78, 0], 0.08, [0.36, 0.019], 0.04),
        plume(58, [-0.102, -0.012, 0.044], [-0.9, 0], 0.22, [0.3, 0.018], 0.04),
    ].flatMap(mirrored);
    return { feathers, tucked };
}
