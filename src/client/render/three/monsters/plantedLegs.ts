import * as THREE from 'three/webgpu';
import type { FootSpot, Gait, Pace, SteppingFoot } from './steppingFeet.ts';
import { createStepping } from './steppingFeet.ts';
import { mix } from './dockRig.ts';

// Legs of monsters that have no knees: one bone, from the hip to the sole. Turned at the hip, such a leg would dig its toes
// into the ground and drag them along. So it is slanted instead: the hip goes with the body, the sole lies flat where the
// foot stands, see `steppingFeet.ts`, and what is between them follows, as a stack of coins that someone pushes over.

/** A leg that hangs on a bone, with its sole straight below that. */
export interface LegSpot {
    bone: THREE.Object3D;
    /** When it is its turn, as a share of a stride. */
    offset: number;
    /** How far the sole is below the bone, if that isn't as far as the bone is above the ground. */
    long?: number;
}

export interface PlantedLeg {
    /** Where its foot is, as seen from the figure. */
    foot: Readonly<SteppingFoot>;
    /** How much something else has the leg, from 0 to 1, such as a pose: then it is as its bone is turned. */
    free: number;
}

export interface LegPace extends Pace {
    /** How far a foot in the air points down, in radians for every metre that it is off the ground, up to `mostTipped`. */
    tips: number;
}
const MOST_TIPPED = 0.7;

/**
 * Puts legs without knees on the ground. Call `walk` first in every frame, and `stand` once the figure and everything that
 * the legs hang on is where it should be. `figure` is right in the `body`, and hips move with their bones.
 */
export function createPlantedLegs(
    body: THREE.Object3D,
    figure: THREE.Object3D,
    spots: readonly LegSpot[],
    pace: Readonly<LegPace>,
): {
    legs: readonly PlantedLeg[];
    /** Where each belongs, to change when it is its turn. */
    places: readonly FootSpot[];
    /** `turned` is how far the figure is turned in the body, as `rotation.y`. */
    walk: (step: number, turned?: number) => Readonly<Gait>;
    stand: () => void;
} {
    const hip = new THREE.Vector3();
    const [toBody, own, posed] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
    /** Where the space of a bone's parent is, as seen from the body. */
    const findParent = (bone: THREE.Object3D) => {
        toBody.identity();
        for (let one = bone.parent; one && one !== body; one = one.parent)
            toBody.premultiply(own.compose(one.position, one.quaternion, one.scale));
        return toBody;
    };
    const scale = figure.scale.x;
    let turnedNow = 0;
    const places = spots.map(({ bone, offset }): FootSpot => {
        hip.copy(bone.position).applyMatrix4(findParent(bone)).divideScalar(scale);
        return { x: hip.x, z: hip.z, offset };
    });
    const { feet, update } = createStepping(body, places, pace);
    const legs = spots.map(({ bone, long }, index) => {
        hip.copy(bone.position).applyMatrix4(findParent(bone)).divideScalar(scale);
        // Made below, from the bone as it is posed and from where the foot is.
        bone.matrixAutoUpdate = false;
        return { bone, long: long ?? hip.y, foot: feet[index]!, free: 0 };
    });
    /** Legs that hang on the same bone are done together, as finding that takes the most time. */
    const groups = [...new Set(legs.map(({ bone }) => bone.parent))].map((parent) => ({
        fromBody: new THREE.Matrix4(),
        own: legs.filter(({ bone }) => bone.parent === parent),
    }));
    return {
        legs,
        places,
        walk: (step, turned = 0) => {
            turnedNow = turned;
            return update(step, scale, turned);
        },
        stand: () => {
            const [turnCos, turnSin] = [Math.cos(turnedNow), Math.sin(turnedNow)];
            for (const { fromBody, own: held } of groups) {
                const [first] = held;
                if (!first) continue;
                const parent = findParent(first.bone);
                fromBody.copy(parent).invert();
                for (const { bone, long, foot, free } of held) {
                    if (free < 1) {
                        hip.copy(bone.position).applyMatrix4(parent);
                        const x = (foot.x * turnCos + foot.z * turnSin) * scale;
                        const y = foot.lift * scale;
                        const z = (foot.z * turnCos - foot.x * turnSin) * scale;
                        const tip = -Math.min(MOST_TIPPED, foot.lift * pace.tips);
                        const flat = Math.cos(tip) * scale;
                        const cos = Math.cos(foot.yaw + turnedNow);
                        const sin = Math.sin(foot.yaw + turnedNow);
                        // Its columns: where the toes point, up the leg to the hip, to its right, and the hip.
                        // prettier-ignore
                        bone.matrix.set(
                            flat * cos,             (hip.x - x) / long, scale * sin, hip.x,
                            Math.sin(tip) * scale,  (hip.y - y) / long, 0,           hip.y,
                            -flat * sin,            (hip.z - z) / long, scale * cos, hip.z,
                            0,                      0,                  0,           1,
                        );
                        bone.matrix.premultiply(fromBody);
                    }
                    if (free > 0) {
                        posed.compose(bone.position, bone.quaternion, bone.scale);
                        const { elements } = bone.matrix;
                        for (let index = 0; index < 16; index++)
                            elements[index] = mix(
                                elements[index] ?? 0,
                                posed.elements[index] ?? 0,
                                Math.min(1, free),
                            );
                    }
                    bone.matrixWorldNeedsUpdate = true;
                }
            }
        },
    };
}

const [upright, flatTurn] = [new THREE.Vector3(), new THREE.Quaternion()];

/**
 * Leans a bone as its rotation says, but leaves whatever lies flat on the ground there: for bodies that glide on a base of
 * their own, which would sink into the floor on one side. Call it once the bone is where it should be.
 */
export function slantBone(bone: THREE.Object3D): void {
    bone.matrixAutoUpdate = false;
    const { position, quaternion, scale, matrix } = bone;
    upright.set(0, scale.y, 0).applyQuaternion(quaternion);
    // Only how it is turned around, without the lean.
    flatTurn.set(0, quaternion.y, 0, quaternion.w).normalize();
    matrix.compose(position, flatTurn, scale);
    matrix.elements[4] = upright.x;
    matrix.elements[5] = upright.y;
    matrix.elements[6] = upright.z;
    bone.matrixWorldNeedsUpdate = true;
}
