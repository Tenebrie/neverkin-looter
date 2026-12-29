import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { createPlantedLegs } from './plantedLegs.ts';
import { addSkins, clamp, createBones, createPaintedMaterial, mix, smooth } from './dockRig.ts';
import {
    FLOOR_MODEL_BONES,
    FLOOR_MODEL_HEIGHT,
    FLOOR_MODEL_LEGS,
    getFloorModelShapes,
} from './floorModelShapes.ts';
import { followTurning } from './turningWeight.ts';

/** How far back it leans when it has reared up, in radians. */
const REARS = 0.95;
/** The bed is this much longer when it is out than when it is folded up, so that it is as long as what it hits. */
const STRETCH = 1.25;
/** The parts of its recovery at which it starts to fold up, and is done. */
const FOLDS = { from: 0.52, to: 0.95 };
/** How far its seat is open, in radians from flat: folded onto itself, and gaping like a mouth. */
const SEAT = { closed: Math.PI, gaping: 0.95 };

/** Short legs, so many steps. */
const PACE = {
    ...{ stride: 0.9, carries: 0.54, lift: 0.09, tips: 2 },
    // Round on the spot, it shuffles, one side after the other.
    turns: { seconds: 0.16, twisted: 0.12, ahead: 0.35, braces: 0.08 },
};
/** How far the ends of its legs are below their bones. */
const SOLE = 0.268;
/** How far to a side its torn wrapping reaches, which is never lower than its middle however it waddles. */
const WIDE = 1.5;

/** How far it has reared up, how far its bed is out, and how hard it has just landed, each from 0 to 1. */
function getUnfolding(pose: ActorView['pose']): { up: number; out: number; jolt: number } {
    if (pose?.name !== 'unfold') return { up: 0, out: 0, jolt: 0 };
    const { progress } = pose;
    if (progress < 0) return { up: smooth(clamp((1 + progress) / 0.6)), out: 0, jolt: 0 };
    const down = clamp(progress / 0.05);
    const folding = smooth(clamp((progress - FOLDS.from) / (FOLDS.to - FOLDS.from)));
    return {
        up: 1 - down,
        out: progress < FOLDS.from ? clamp(progress / 0.07) : 1 - folding,
        jolt: progress > 0.04 ? Math.exp(-(progress - 0.04) * 14) : 0,
    };
}

/**
 * A sofa bed that waddles on four short legs, lifting one side after the other. It rears up on its hind legs with its
 * seat gaping, and comes down as a bed.
 */
export const createFloorModel: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / FLOOR_MODEL_HEIGHT);
    body.add(figure);
    const material = createPaintedMaterial(createMaterial);
    const bones = createBones(figure, FLOOR_MODEL_BONES);
    const shapes = getFloorModelShapes(model.color);
    addSkins(figure, bones, material, [
        { shape: shapes.body, castsShadow: true },
        { shape: shapes.small, castsShadow: false },
    ]);

    const { heels, frame, back, near, middle, far, tag } = bones;
    const height = FLOOR_MODEL_BONES.frame.at[1];
    const seed = Math.random() * 100;
    const pace = { ...PACE, isPlanted: false };
    const { legs, walk, stand } = createPlantedLegs(
        body,
        figure,
        FLOOR_MODEL_LEGS.map((name) => ({
            bone: bones[name],
            long: SOLE,
            offset: (name.endsWith('Left') ? 0.5 : 0) + (name.startsWith('front') ? 0.06 : 0),
        })),
        pace,
    );
    const turnOn = followTurning(body);
    let swing = 0;
    let swingSpeed = 0;
    return {
        body,
        materials: [material],
        sway(clock, step, flash, pose) {
            const { up, out, jolt } = getUnfolding(pose);
            const { legs: behind, drag } = turnOn(step);
            // All of it comes round late, on legs that shuffle after it, and tips outwards.
            const loose = (1 - up) * (1 - out);
            const late = 0.45 * behind * loose;
            pace.isPlanted = Math.max(up, out) > 0.2;
            const { phase, gait } = walk(step, late);
            const breath = Math.sin(clock * 1.3 + seed);
            // Every now and then it lets out its air, as one does who has stood all day.
            const sigh = clamp(Math.sin(clock * 0.45 + seed) * 6 - 5) * (1 - gait) * (1 - up);

            const tremble = Math.sin(clock * 47) * 0.014 * up;
            const waddle = Math.sin(phase) * 0.05 * gait;
            const roll = waddle + 0.03 * drag * loose;
            heels.rotation.z = up * REARS + tremble + flash * 0.09;
            heels.position.y = 0.12 * up;
            heels.position.x = FLOOR_MODEL_BONES.heels.at[0] + 0.15 * up;
            frame.position.y = height + Math.abs(roll) * WIDE - 0.035 * sigh - 0.07 * jolt;
            frame.rotation.set(
                roll,
                Math.cos(phase) * 0.09 * gait + late,
                Math.sin(phase * 2) * 0.03 * gait,
            );
            back.rotation.z =
                0.02 * breath +
                0.12 * up -
                0.22 * jolt +
                0.05 * sigh +
                0.05 * gait * Math.sin(phase * 2);
            back.rotation.x = 0.05 * drag * loose;
            back.scale.set(1 + 0.03 * breath, 1 - 0.05 * sigh, 1);

            // It gapes as it rears up, and all of it comes out on the way down.
            const gape = Math.max(up, 0.06 * sigh + Math.abs(Math.sin(phase)) * 0.05 * gait);
            near.rotation.z =
                mix(mix(SEAT.closed, SEAT.gaping, gape), 0, smooth(out)) + 0.06 * jolt * out;
            near.scale.x = mix(1, STRETCH, out);
            middle.rotation.z = mix(-SEAT.closed, 0, smooth(clamp(out * 1.4 - 0.4)));
            far.rotation.z = mix(SEAT.closed, 0, smooth(clamp(out * 1.8 - 0.8))) + 0.16 * jolt;
            // Folded up they are inside the seat, where there is no room for them.
            const room = clamp(out * 5);
            middle.scale.set(Math.max(0.001, room), Math.max(0.001, room), room > 0 ? 0.99 : 0.001);
            far.scale.set(1, 1, 0.99);

            for (const [index, name] of FLOOR_MODEL_LEGS.entries()) {
                const isLeft = name.endsWith('Left');
                const isFront = name.startsWith('front');
                // In the air, its front legs paddle. Its hind ones stay on the floor.
                const paddle = Math.sin(clock * 14 + (isLeft ? Math.PI : 0)) * 0.45 * up;
                bones[name].rotation.z = isFront ? paddle + 0.2 * up : -REARS * up;
                bones[name].rotation.x = -waddle;
                legs[index]!.free = isFront ? clamp(up * 4) : 0;
            }

            // The tag swings after it.
            const wanted =
                Math.cos(phase) * 0.4 * gait +
                up * 0.6 -
                jolt * 0.9 +
                flash * 0.7 -
                0.3 * drag * loose;
            swingSpeed += ((wanted - swing) * 90 - swingSpeed * 5) * Math.min(step, 0.03);
            swing += swingSpeed * Math.min(step, 0.03);
            tag.rotation.set(-0.1 - waddle, 0, swing - heels.rotation.z);
            stand();
        },
    };
};
