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

/**
 * How loosely it lies there. The elbow is `at` about that spot of the chest, in the proportions of a person, and as that
 * speeds up or slows down in the world, it stays behind: by `lags` metres for each metre a second between how fast it goes
 * now and how fast it went a moment ago, which are smoothed by `now` and `before` per second. So it is a step, a turn or a
 * stop that moves the arm, and nothing else.
 */
const LOOSE = {
    ...{ at: new THREE.Vector3(-0.12, 0.3, -0.36), lags: 0.075, most: 0.13, now: 24, before: 7 },
    /** How much of that the hand does as well, along the back and away from it. */
    hand: 0.3,
};
/** Faster than this in a frame, in metres a second, they were put somewhere else. */
const ELSEWHERE = 45;
/**
 * From which speed on they run, and altogether, in metres a second. The hand then lies a little lower and further from the back,
 * and the chest is turned less for it, as it has to go ahead.
 */
const RUNS = { from: 3, all: 6.5, lower: 0.035, off: 0.03, turned: 0.55 };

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
    const [at, last, now, before] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
        THREE.Vector3,
    ];
    const facing = new THREE.Quaternion();
    /** How much of a run they are in, from 0 to 1. */
    let runs = 0;
    let isPlaced = false;
    let busy = 0;
    let isNew = true;
    const free = {
        /** From 0, wherever else it would be, to 1, behind the back. */
        amount: 0,
        /** How far its elbow is dragged behind by how the body moves, in metres, as seen from the chest. */
        dragged: new THREE.Vector3(),
        /** How far the chest and the hips are turned for it. */
        get turn() {
            return free.amount * OPEN.turn * (1 - RUNS.turned * runs);
        },
        get hips() {
            return free.turn * OPEN.hips;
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
        /** Has the elbow follow the chest as that is in this frame. `size` as in `place`. */
        follow(chest: THREE.Object3D, size: number, step: number): void {
            if (step <= 0) return;
            chest.updateWorldMatrix(true, false);
            at.copy(LOOSE.at).multiplyScalar(size).applyMatrix4(chest.matrixWorld);
            last.subVectors(at, last).divideScalar(step);
            const isElsewhere = !isPlaced || last.length() > ELSEWHERE;
            if (!isElsewhere) {
                now.lerp(last, 1 - Math.exp(-step * LOOSE.now));
                before.lerp(now, 1 - Math.exp(-step * LOOSE.before));
            }
            isPlaced = true;
            last.copy(at);
            runs = ramp(Math.hypot(before.x, before.z), RUNS.from, RUNS.all);
            const { dragged } = free;
            dragged.subVectors(before, now).multiplyScalar(LOOSE.lags);
            const far = dragged.length();
            // It gives easily at first, and less and less.
            if (far > 0) dragged.multiplyScalar((LOOSE.most * Math.tanh(far / LOOSE.most)) / far);
            dragged
                .applyQuaternion(chest.getWorldQuaternion(facing).invert())
                .multiplyScalar(free.amount * size);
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
            // Never into the back.
            const { x, y, z } = free.dragged;
            hand.x += Math.min(0, x * LOOSE.hand) - RUNS.off * runs * amount * size;
            hand.y += y * LOOSE.hand - RUNS.lower * runs * amount * size;
            hand.z += z * LOOSE.hand;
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
