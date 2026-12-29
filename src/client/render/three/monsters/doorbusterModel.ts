import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import {
    addSkins,
    clamp,
    createBones,
    createPaintedMaterial,
    followWalk,
    mix,
    smooth,
} from './dockRig.ts';
import { DOORBUSTER_BONES, DOORBUSTER_HEIGHT, getDoorbusterShape } from './doorbusterShapes.ts';

/** How it holds itself as soon as it stands still: how each arm and leg is turned, and its head. */
const DISPLAYS = [
    { right: [0.25, 0.1], left: [0.9, -0.35], legs: [0.1, -0.12], head: 0.3 },
    { right: [0.1, 0.5], left: [0.3, 1.9], legs: [-0.05, 0.2], head: -0.4 },
    { right: [0.55, -0.4], left: [0.2, 0.6], legs: [0.22, -0.1], head: 0.1 },
    { right: [1.35, 0.2], left: [0.5, 0.1], legs: [0.02, 0.06], head: -0.2 },
] as const;
/** How fast it snaps into another pose, per second. Never smooth, as it is made to stand still. */
const SNAP = 22;

/** How far its bag is drawn back, and how far it has hit, each from 0 to 1. */
function getSwing(pose: ActorView['pose']): { back: number; struck: number } {
    if (pose?.name !== 'bagSwing') return { back: 0, struck: 0 };
    const { progress } = pose;
    if (progress < 0) return { back: smooth(clamp((1 + progress) / 0.7)), struck: 0 };
    const through = smooth(clamp(progress / 0.15));
    return { back: 1 - through, struck: through * (1 - smooth(clamp((progress - 0.35) / 0.6))) };
}

/**
 * One of the crowd that waits for a sale to begin. It runs on stiff legs with its bag held high, and whenever it stops, it
 * stands there like something in a window, each in a pose of its own.
 */
export const createDoorbuster: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    const own = 0.92 + Math.random() * 0.16;
    figure.scale.setScalar((model.height / DOORBUSTER_HEIGHT) * own);
    body.add(figure);
    const material = createPaintedMaterial(createMaterial);
    const bones = createBones(figure, DOORBUSTER_BONES);
    addSkins(figure, bones, material, [{ shape: getDoorbusterShape(), castsShadow: true }]);
    const { hips, chest, head, rightArm, leftArm, bag } = bones;
    const display = DISPLAYS[Math.floor(Math.random() * DISPLAYS.length)]!;
    const walkOn = followWalk(body, 1.5);
    let running = 0;
    let swing = 0;
    return {
        body,
        materials: [material],
        folds: { chest: bones.chest, head: bones.head, arms: [bones.rightArm, bones.leftArm] },
        sway(_clock, step, flash, pose) {
            const { phase, gait } = walkOn(step);
            const { back, struck } = getSwing(pose);
            running += (Number(gait > 0.35) - running) * (1 - Math.exp(-step * SNAP));
            const stride = Math.sin(phase);
            hips.position.y = 0.8 + Math.abs(Math.cos(phase)) * 0.05 * running;
            hips.rotation.set(0, stride * 0.2 * running, -0.12 * running);
            chest.rotation.set(
                0,
                -stride * 0.35 * running + 0.7 * struck - 0.6 * back,
                -0.22 * running + 0.12 * back - 0.15 * struck + flash * 0.25,
            );
            head.rotation.set(0, display.head * (1 - running), 0.2 * running + flash * 0.4);
            for (const [side, leg, shin, at] of [
                [1, bones.rightLeg, bones.rightShin, display.legs[0]],
                [-1, bones.leftLeg, bones.leftShin, display.legs[1]],
            ] as const) {
                const swung = side * stride;
                leg.rotation.z = mix(at, 0.12 + swung * 0.85, running);
                // Its knee bends as the leg comes forward.
                const lifted = Math.max(0, side * Math.cos(phase));
                shin.rotation.z = mix(Math.min(0, at) * 0.4, -0.12 - lifted * 1.25, running);
            }
            // The bag is what it came for, so it goes first.
            const [out, ahead] = display.right;
            rightArm.rotation.set(
                -mix(out, 0.35, running) * (1 - struck),
                0,
                mix(ahead, 2.1 + stride * 0.25, running) * (1 - back * 0.6) -
                    0.8 * back +
                    struck * 0.5,
            );
            const [leftOut, leftAhead] = display.left;
            leftArm.rotation.set(
                mix(leftOut, 0.2, running),
                0,
                mix(leftAhead, 0.5 + stride * 1.1, running),
            );
            // It hangs down whatever the arm does, but for how it swings.
            const lag = -Math.sin(phase * 2) * 0.25 * running - struck * 1.2 + back * 0.6;
            swing += (lag - swing) * (1 - Math.exp(-step * 14));
            bag.rotation.set(
                -rightArm.rotation.x,
                0,
                -rightArm.rotation.z - chest.rotation.z - hips.rotation.z + swing,
            );
        },
    };
};
