import * as THREE from 'three/webgpu';
import type { Plumage, Three } from './birdPlumage.ts';
import { isMarked, paintIn } from './birdPlumage.ts';
import { createPlume } from './facetedSkin.ts';
import {
    createBlade,
    createLoft,
    mergeShapes,
    mirrorShape,
    paintShape,
    ramp,
} from './loftShapes.ts';
import { createLyingChain } from './lyingChain.ts';
import type { GrowingPlaces, Growth } from './personShapes.ts';
import { createSpring } from './spring.ts';

// The wings of a bird person, which are apart from the arms, and folded behind them.

const paint = new THREE.Color();

/** How long the outermost and the innermost feather of a wing is. Those inside end above the tail, which lies between both. */
const LONGEST = [0.98, 0.32] as const;

/** One wing, folded: short feathers over longer ones, from the shoulder down. Made for the right side. */
function createWing({ main, dark, pale, isSpeckled }: Plumage): THREE.BufferGeometry {
    /** Rows from below to above: how many feathers, how long the first and the last are, and how far out they lie. */
    const rows = [
        { count: 7, long: LONGEST, width: 0.068, out: 0, one: dark },
        { count: 6, long: [0.6, 0.27], width: 0.066, out: 0.014, one: main },
        { count: 5, long: [0.34, 0.18], width: 0.062, out: 0.028, one: main },
    ] as const;
    const feathers = rows.flatMap(({ count, long: [first, last], width, out, one }, row) =>
        Array.from({ length: count }, (_, index) => {
            const part = index / (count - 1);
            const length = first + (last - first) * part;
            // The longest are on the outside, and all of them point down and a little back.
            const from: Three = [-0.02 - part * 0.05, -0.07 + row * 0.02, 0.045 - part * 0.1 + out];
            const to: Three = [
                -0.12 - part * 0.06 - length * 0.14,
                -length,
                0.1 - part * 0.15 + out + length * 0.05,
            ];
            return paintShape(
                // Turned further back towards the middle, or else one would see the inner ones from their edge.
                createBlade(from, to, width, [-0.55 - part * 0.45, 0, 0.83 - part * 0.75]),
                (_corner, normal, middle) => {
                    const isTip = -middle.y > length * 0.6;
                    const own = isSpeckled && isMarked(middle) ? dark : one;
                    return paint
                        .copy(own)
                        .lerp(pale, isTip && row > 0 ? 0.16 : 0)
                        .multiplyScalar(1 - 0.25 * ramp(normal.y, 0, -0.9));
                },
            );
        }),
    );
    // Where it grows from, under short feathers that lie close.
    const shoulder = createLoft(
        [
            { at: [0.02, 0.03, 0.015], size: [0.022, 0.035] },
            { at: [-0.03, -0.03, 0.03], size: [0.03, 0.068] },
            { at: [-0.07, -0.15, 0.03], size: [0.02, 0.06] },
        ],
        { up: [-1, 0, 0.6], sides: 6, start: 0.02, end: 0.06 },
    );
    const coverts = [-0.6, 0.6, 0].map((aside, index) =>
        paintShape(
            createPlume(
                [-0.015 - (index % 2) * 0.004, 0.035, 0.025 + aside * 0.045],
                [-0.105, -0.17 - (index % 2) * 0.03, 0.05 + aside * 0.08],
                0.042,
                [-0.85, 0.2, 0.55],
            ),
            paintIn(main),
        ),
    );
    return mergeShapes([paintShape(shoulder, paintIn(main)), ...feathers, ...coverts]);
}

/** Where a wing grows from, and how far back it slants by itself, in radians. */
const WING = { x: -0.08, y: 0.5, z: 0.065, slant: 0.27 };

/** How far out both wings are held at rest, and at most to make room for the tail, in radians. */
const HELD = { rest: 0.13, most: 1.1 };
/** How soon they make room, and how soon they come back, per second. */
const ROOM = { out: 60, back: 7 };

/**
 * How thick a sleeve is around an elbow that comes back, with some room, in metres, and how near one is to where a wing
 * grows from before it lifts that.
 */
const ELBOW = { room: 0.085, from: 0.05, all: 0.16 };

/** How far out the inner edge of a wing is, this far down it, as an angle from where it grows. */
function getInnerEdge(down: number): number {
    const [first, last] = LONGEST;
    const part = Math.min(1, Math.max(0, (first - down) / (first - last)));
    return Math.atan2(0.04 - 0.14 * part + 0.05 * down, down);
}

/**
 * Grows both wings, and returns what moves them. They lift as she runs or jumps, and stay over her clothes and on either
 * side of her tail, whose edges are `beside`, also while her chest turns ahead of her hips.
 */
export function growWings(
    plumage: Plumage,
    { chest, pelvis }: GrowingPlaces,
    material: THREE.Material,
    beside: readonly THREE.Vector3[],
) {
    const shape = createWing(plumage);
    const wings = [-1, 1].map((side) => {
        const wing = new THREE.Group();
        wing.name = 'wing';
        wing.position.set(WING.x, WING.y, side * WING.z);
        wing.add(new THREE.Mesh(side < 0 ? mirrorShape(shape.clone()) : shape, material));
        chest.add(wing);
        const lie = createLyingChain({
            root: { back: -WING.x, up: WING.y },
            links: [{ long: 1, half: 0.13 }],
            above: 0.03,
        });
        // It is lifted in time for the elbow, and sinks after it without a swing.
        return { wing, side, lie, room: 0, lifted: createSpring(6, 1) };
    });
    const open = createSpring(2.6, 0.6, 1.2);
    const toChest = new THREE.Matrix4();
    const near: THREE.Vector3[] = [];
    const spot = new THREE.Vector3();
    const wanted = [0];
    return ({ clock, step, pace, rise, clothes, elbows }: Growth) => {
        const spread = open.update(pace * 0.3 + Math.min(1, rise * 2.5), 0, step);
        const breath = Math.sin(clock * 1.9) * 0.012;
        pelvis.updateWorldMatrix(true, false);
        chest.updateWorldMatrix(true, false);
        toChest.copy(chest.matrixWorld).invert().multiply(pelvis.matrixWorld);
        while (near.length < clothes.length) near.push(new THREE.Vector3());
        near.length = clothes.length;
        wanted[0] = WING.slant + spread * 0.3;
        for (const own of wings) {
            const { wing, side, lie } = own;
            let least = 0;
            for (let index = 0; index < beside.length; index++) {
                const point = beside[index];
                if (!point) continue;
                spot.copy(point).applyMatrix4(toChest).sub(wing.position);
                const down = -spot.y;
                const far = Math.sqrt(down * down + spot.z * spot.z);
                if (down < 0.12 || far > LONGEST[0] + 0.05) continue;
                least = Math.max(least, Math.atan2(side * spot.z, down) - getInnerEdge(far) + 0.03);
            }
            const speed = least > own.room ? ROOM.out : ROOM.back;
            own.room += (Math.min(HELD.most, least) - own.room) * (1 - Math.exp(-step * speed));
            // By index, as `for ... of` makes an object for each step in Firefox, and clothes have hundreds of points.
            for (let index = 0; index < clothes.length; index++) {
                const point = clothes[index];
                const at = near[index];
                if (point && at) at.copy(point).applyMatrix4(toChest).z -= side * 0.17;
            }
            const [lying = WING.slant] = lie(wanted, near, step);
            const elbow = elbows[side < 0 ? 0 : 1];
            const [out, down] = [WING.x - elbow.x + ELBOW.room, WING.y - elbow.y];
            const over = Math.atan2(out, Math.max(0.02, down)) - lying;
            const share = ramp(Math.hypot(out, down), ELBOW.from, ELBOW.all);
            const angle = lying + own.lifted.update(Math.max(0, over) * share, 0, step);
            wing.rotation.set(
                -side * Math.max(HELD.rest + breath + spread * 0.75, own.room),
                side * spread * 0.35,
                WING.slant - angle,
            );
        }
    };
}
