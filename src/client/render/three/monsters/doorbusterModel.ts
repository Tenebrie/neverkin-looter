import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import type { LegBend } from '../legs.ts';
import { reachWithLeg } from '../legs.ts';
import { createStepping } from './steppingFeet.ts';
import { addSkins, clamp, createBones, createPaintedMaterial, mix, smooth } from './dockRig.ts';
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

/** It runs on its toes. */
const PACE = { stride: 1.35, carries: 0.36, lift: 0.2 };
/** Its leg: how long it is above the knee, and from there to the tip of its toes, which is so far ahead of the shin. */
const LEG = { upper: 0.38, lower: 0.419, toes: Math.atan2(0.125, 0.4) };

/** How its knee is turned in a pose, by how its leg is. */
const getShinTurn = (leg: number) => Math.min(0, leg) * 0.4;
/** How high its hips are over the tip of its toes, by how its leg and its shin are turned. */
const getHipHeight = (leg: number, shin: number) =>
    LEG.upper * Math.cos(leg) +
    LEG.lower * Math.cos(leg + shin + LEG.toes) -
    DOORBUSTER_BONES.rightLeg.at[1];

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
    const { feet, update: stepOn } = createStepping(
        body,
        [
            { x: 0.05, z: DOORBUSTER_BONES.rightLeg.at[2], offset: 0 },
            { x: 0.05, z: DOORBUSTER_BONES.leftLeg.at[2], offset: 0.5 },
        ],
        PACE,
    );
    const [toHips, foot] = [new THREE.Matrix4(), new THREE.Vector3()];
    const bend: LegBend = { aside: 0, ahead: 0, knee: 0 };
    let running = 0;
    let swing = 0;
    return {
        body,
        materials: [material],
        folds: { chest: bones.chest, head: bones.head, arms: [bones.rightArm, bones.leftArm] },
        sway(_clock, step, flash, pose) {
            const { phase, gait } = stepOn(step, figure.scale.x);
            const { back, struck } = getSwing(pose);
            running += (Number(gait > 0.35) - running) * (1 - Math.exp(-step * SNAP));
            const stride = Math.sin(phase);
            hips.position.y = 0.74 + Math.abs(Math.cos(phase)) * 0.04;
            hips.rotation.set(0, stride * 0.2 * running, -0.12 * running);
            chest.rotation.set(
                0,
                -stride * 0.35 * running + 0.7 * struck - 0.6 * back,
                -0.22 * running + 0.12 * back - 0.15 * struck + flash * 0.25,
            );
            head.rotation.set(0, display.head * (1 - running), 0.2 * running + flash * 0.4);
            toHips.compose(hips.position, hips.quaternion, hips.scale).invert();
            for (const [index, leg, shin, at] of [
                [0, bones.rightLeg, bones.rightShin, display.legs[0]],
                [1, bones.leftLeg, bones.leftShin, display.legs[1]],
            ] as const) {
                const { x, z, lift } = feet[index]!;
                foot.set(x, lift, z).applyMatrix4(toHips).sub(leg.position);
                reachWithLeg(LEG, foot.x, foot.y, foot.z, bend);
                leg.rotation.set(bend.aside * running, 0, mix(at, bend.ahead, running));
                shin.rotation.z = mix(getShinTurn(at), -bend.knee - LEG.toes, running);
            }
            // Once it stands, as high as the longer leg holds it.
            const held = Math.max(
                getHipHeight(bones.rightLeg.rotation.z, bones.rightShin.rotation.z),
                getHipHeight(bones.leftLeg.rotation.z, bones.leftShin.rotation.z),
            );
            hips.position.y = mix(held, hips.position.y, running);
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
