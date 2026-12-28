import * as THREE from 'three/webgpu';
import type { ClothSpec } from './cloth.ts';
import type { Clip } from './moves/allMoves.ts';
import { ramp } from './loftShapes.ts';
import { createSpring } from './spring.ts';

// What an empty left hand does while the right one has a weapon: it rests behind the back, as that of a fencer.

/** Where an empty hand is, beside a weapon in the other one. */
export type FreeHand =
    /** Behind the back at the waist, with the shoulder of the weapon ahead. */
    | 'behindBack'
    /** Hanging at the side, or wherever its body has it. */
    | 'atSide'
    /** On the weapon, as `Rest.both` says. */
    | 'onWeapon';

/** How far the chest turns to the left for it, in radians, and how much of that the hips do as well. */
const OPEN = { turn: 0.36, hips: 0.55 };
/** How much a body does in a move until it needs the other arm for balance, as the most of each. */
const LARGE = { turn: 1.12, step: 0.6, lean: 0.29, sink: 0.28, spin: 0.5, rise: 0.05 };
/** A hand that goes further than this has a part in the move, in metres. With the weapon, it is mostly for show. */
const TAKES_PART = { withWeapon: 0.8, without: 0.42 };
/** For how long it stays out after a move, in seconds, so that it doesn't go back between two of them. */
const LINGERS = 0.3;
/** How often a second it would swing, on its way out and back. */
const QUICK = { out: 3.5, back: 2 };
/** How far from the middle it goes around the body, and how much lower on the way, in metres, in the proportions of a person. */
const AROUND = { far: 0.27, low: 0.13 };
/** How far outside of the shoulder it passes that, and how near it has to be for it. Closer, an arm would whip around. */
const SHOULDER = { outside: 0.24, near: 0.22 };

/** From its lowest to its highest. */
const getRange = (values: readonly number[] | undefined) =>
    values ? Math.max(...values) - Math.min(...values) : 0;

/** Whether the other hand can stay behind the back in a move, as neither the move nor its balance needs it. */
export function leavesHandFree({ tracks, usesWeapon }: Clip): boolean {
    if (getRange(tracks.both?.values) > 0 || tracks.drum) return false;
    const far = Math.hypot(
        ...[tracks.otherX, tracks.otherY, tracks.otherZ].map((track) => getRange(track?.values)),
    );
    if (far > (usesWeapon ? TAKES_PART.withWeapon : TAKES_PART.without)) return false;
    return (Object.keys(LARGE) as (keyof typeof LARGE)[]).every(
        (channel) => getRange(tracks[channel]?.values) < LARGE[channel],
    );
}

/** Brings an empty hand behind the back and out again. */
export function createFreeHand() {
    const known = new WeakMap<Clip, boolean>();
    const isFree = (clip: Clip) => {
        const free = known.get(clip) ?? leavesHandFree(clip);
        known.set(clip, free);
        return free;
    };
    const [out, back] = [createSpring(QUICK.out, 1), createSpring(QUICK.back, 1)];
    let busy = 0;
    let isNew = true;
    const free = {
        /** From 0, wherever else it would be, to 1, behind the back. */
        amount: 0,
        /** How far the chest and the hips are turned for it. */
        get turn() {
            return free.amount * OPEN.turn;
        },
        get hips() {
            return free.amount * OPEN.turn * OPEN.hips;
        },
        /** Moves on by a frame. `isWanted` is whether it has nothing else to do, apart from the move that goes on. */
        update(step: number, isWanted: boolean, playing: Clip | undefined): void {
            const isNeeded = playing !== undefined && !isFree(playing);
            busy = isNeeded ? LINGERS : Math.max(0, busy - step);
            const wanted = isWanted && busy === 0 ? 1 : 0;
            const [spring, other] = wanted > free.amount ? [back, out] : [out, back];
            if (isNew) spring.value = wanted;
            isNew = false;
            free.amount = Math.min(1, Math.max(0, spring.update(wanted, 0, step)));
            // Whichever has it next goes on from there.
            other.value = spring.value;
            other.velocity = spring.velocity;
        },
        /**
         * Moves a left hand towards `spot` behind the back, around the body rather than through it, and past its
         * `shoulder` rather than into it. `size` is how long the arm is compared to that of a person.
         */
        place(
            hand: THREE.Vector3,
            spot: Readonly<THREE.Vector3>,
            shoulder: Readonly<THREE.Vector3>,
            size: number,
        ): void {
            const { amount } = free;
            if (amount <= 0) return;
            // Around the left side. A hand that is behind them on the right, as over a shoulder, has gone further that way.
            const around = Math.atan2(hand.z, hand.x);
            const from = around > Math.PI / 2 ? around - Math.PI * 2 : around;
            const to = Math.atan2(spot.z, spot.x);
            const angle = from + (to - from) * amount;
            const [near, far] = [Math.hypot(hand.x, hand.z), Math.hypot(spot.x, spot.z)];
            // Widest halfway there, where the hips are, and low, as an arm swings rather than folds.
            const beside = ramp(amount, 0, 0.35) * (1 - ramp(amount, 0.45, 1));
            const direct = near + (far - near) * amount;
            const wide = direct + Math.max(0, AROUND.far * size - direct) * beside;
            hand.set(
                Math.cos(angle) * wide,
                hand.y + (spot.y - hand.y) * amount - AROUND.low * size * beside,
                Math.sin(angle) * wide,
            );
            const away = Math.hypot(hand.x - shoulder.x, hand.y - shoulder.y) / size;
            const short = SHOULDER.outside * size - (shoulder.z - hand.z);
            // Only for as long as it is on its way.
            const share = ramp(away, SHOULDER.near, 0) * ramp(amount, 0, 0.12);
            hand.z -= Math.max(0, short) * share;
        },
    };
    return free;
}

/** How far a hand is behind what it lies on, and from the middle to its wrist, in metres. */
const LIES = { above: 0.05, aside: -0.085 };
/** How far up and down from there clothes may be in its way, and to either side. */
const NEAR = { up: 0.07, aside: 0.13 };

/** Finds where a wrist rests on a back `up` from the hips, whatever is worn there: `shapes`, and rows of `cloth`. */
export function findRest(
    up: number,
    shapes: readonly (THREE.BufferGeometry | undefined)[],
    cloth: readonly ClothSpec[],
): THREE.Vector3 {
    let back = 0;
    for (const shape of shapes) {
        const position = shape?.getAttribute('position');
        for (let index = 0; index < (position?.count ?? 0); index++) {
            const [x = 0, y = 0, z = 0] = [
                position?.getX(index),
                position?.getY(index),
                position?.getZ(index),
            ];
            if (Math.abs(y - up) < NEAR.up && Math.abs(z) < NEAR.aside) back = Math.max(back, -x);
        }
    }
    for (const { y, back: reach } of cloth.flatMap(({ rows }) => rows))
        if (Math.abs(y - up) < NEAR.up) back = Math.max(back, reach);
    return new THREE.Vector3(-back - LIES.above, up, LIES.aside);
}
