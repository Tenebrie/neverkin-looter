import type * as THREE from 'three/webgpu';
import type { Foot } from '../legs.ts';
import type { StridePlace } from '../striding.ts';
import { createStriding } from '../striding.ts';
import { getBodyTurn } from '../tippedBodies.ts';
import { clamp, smooth } from './dockRig.ts';

// Feet of monsters that take real steps, whichever way they go and however they turn: each stays where it was put until it
// is its turn, and once nobody walks any more, each steps back to where it belongs.

/** Where a foot belongs, as seen from the figure, and when it is its turn, as a share of a stride. */
export interface FootSpot {
    x: number;
    z: number;
    offset: number;
}

export interface Pace {
    /** The ground that a stride covers, in the measures of the figure. */
    stride: number;
    /** The share of a stride for which a foot carries the body. */
    carries: number;
    /** How high a foot gets on its way. */
    lift: number;
}

/** What the rest of the body goes by. */
export interface Gait {
    /** How far through its stride it is, in radians. */
    phase: number;
    /** How much it walks rather than stands, from 0 to 1. */
    gait: number;
    /** How fast it goes, in metres a second, ahead and to its right, both smoothed. */
    ahead: number;
    aside: number;
    /** How long it has stood still. */
    still: number;
}

/** Faster than anyone can run, it was put somewhere else. */
const ELSEWHERE = 60;
/** Slower than this, it only shifts its weight. */
const LEAST = 0.3;
/** How long a step back to its place takes, and how far from there a foot has to be to take one. */
const SETTLE = { seconds: 0.2, away: 0.12 };
/** The furthest that a foot gets from its place, as a share of a stride. */
const REACH = 0.6;

/**
 * Has a body step. Call `update` once per frame, with how much larger the figure is than it was made, and how far it has
 * turned in the body. `feet` are then where they are, as seen from the figure, and always the same objects.
 */
export function createStepping(
    body: THREE.Object3D,
    spots: readonly FootSpot[],
    { stride, carries, lift }: Pace,
) {
    const striding = createStriding(spots.length);
    const states = spots.map((spot, index) => ({
        ...{ index, spot, foot: { x: spot.x, z: spot.z, lift: 0 } },
        /** How far it has come on its way back to its place, or 1 once it is there. */
        settled: 1,
    }));
    const walk: Gait = {
        ...{ gait: 0, ahead: 0, aside: 0, still: 0 },
        phase: Math.random() * Math.PI * 2,
    };
    const stand = { x: 0, z: 0, turn: 0, size: 1 };
    const place: StridePlace = { x: 0, z: 0, lift: 0, swing: undefined };
    const velocity = { x: 0, z: 0 };
    let isPlaced = false;
    return {
        feet: states.map(({ foot }): Readonly<Foot> => foot),
        update: (step: number, scale: number, turned = 0): Readonly<Gait> => {
            const { x, z } = body.position;
            const goneX = isPlaced ? x - stand.x : 0;
            const goneZ = isPlaced ? z - stand.z : 0;
            isPlaced = true;
            const size = scale * body.scale.x;
            const turn = getBodyTurn(body);
            stand.x = x;
            stand.z = z;
            stand.turn = turn + turned;
            stand.size = size;
            if (step <= 0) return walk;

            const gone = Math.hypot(goneX, goneZ);
            const speed = gone / step > ELSEWHERE ? 0 : gone / step;
            const soon = 1 - Math.exp(-step * 12);
            velocity.x += ((speed > 0 ? goneX / step : 0) - velocity.x) * soon;
            velocity.z += ((speed > 0 ? goneZ / step : 0) - velocity.z) * soon;
            const walks = speed > LEAST;
            if (walks) walk.phase += (gone / size / stride) * Math.PI * 2;
            walk.gait += ((walks ? clamp(speed / 1.5) : 0) - walk.gait) * soon;
            walk.still = walks ? 0 : walk.still + step;
            const cos = Math.cos(turn);
            const sin = Math.sin(turn);
            walk.ahead = velocity.x * cos - velocity.z * sin;
            walk.aside = velocity.x * sin + velocity.z * cos;

            // Which way the ground goes by, as seen from the figure, as far as a foot gets to either side of its place.
            const fast = Math.max(LEAST, Math.hypot(velocity.x, velocity.z));
            const half = (stride * carries) / 2 / fast;
            const figureCos = Math.cos(stand.turn) * half;
            const figureSin = Math.sin(stand.turn) * half;
            const alongX = velocity.x * figureCos - velocity.z * figureSin;
            const alongZ = velocity.x * figureSin + velocity.z * figureCos;
            // Those that have to go back to their places take turns, as they do in a stride.
            let turnOf: number | undefined;
            for (const state of states) {
                const { index, spot, foot } = state;
                place.x = spot.x;
                place.z = spot.z;
                place.lift = 0;
                place.swing = undefined;
                if (walks) {
                    state.settled = 0;
                    const turns = walk.phase / (Math.PI * 2) + spot.offset;
                    const share = turns - Math.floor(turns);
                    const way = (share - carries) / (1 - carries);
                    const at = way < 0 ? 1 - (2 * share) / carries : 2 * smooth(way) - 1;
                    place.x += alongX * at;
                    place.z += alongZ * at;
                    if (way >= 0) {
                        place.swing = way;
                        place.lift = Math.sin(way * Math.PI) * lift;
                    }
                } else {
                    const away = Math.hypot(foot.x - spot.x, foot.z - spot.z);
                    if (state.settled >= 1 && away > SETTLE.away) state.settled = 0;
                    if (state.settled < 1) turnOf ??= spot.offset;
                    if (state.settled < 1 && turnOf === spot.offset) {
                        state.settled = Math.min(1, state.settled + step / SETTLE.seconds);
                        place.swing = state.settled;
                        place.lift = Math.sin(state.settled * Math.PI) * lift * 0.6;
                    } else if (state.settled < 1) {
                        // It waits for its turn where it is.
                        place.x = foot.x;
                        place.z = foot.z;
                    }
                }
                const now = striding.update(index, place, foot, stand, step);
                foot.x = now.x;
                foot.z = now.z;
                foot.lift = now.lift;
                // Nobody leaves a foot behind, not even when they are thrown.
                const awayX = foot.x - spot.x;
                const awayZ = foot.z - spot.z;
                const away = Math.hypot(awayX, awayZ);
                if (away > stride * REACH) {
                    foot.x = spot.x + (awayX / away) * stride * REACH;
                    foot.z = spot.z + (awayZ / away) * stride * REACH;
                    striding.release(index);
                }
            }
            return walk;
        },
    };
}
