import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import type { LegBend } from '../legs.ts';
import { bendLeg as setLeg, reachWithLeg } from '../legs.ts';
import { createSpring } from '../spring.ts';
import { bendLeg as aimArm } from './boneSkin.ts';
import { addSkins, clamp, createBones, createPaintedMaterial, mix, smooth } from './dockRig.ts';
import { createStepping } from './steppingFeet.ts';
import {
    getWaiterShapes,
    WAITER_ARM,
    WAITER_BONES,
    WAITER_FEET,
    WAITER_HEIGHT,
    WAITER_LEG,
} from './waiterShapes.ts';

/** How stiffly he walks: long steps, with hardly any bend in his knees. */
const PACE = { stride: 1.4, carries: 0.55, lift: 0.07 };
/** Where his hands are, as seen from his chest. */
const TRAY = new THREE.Vector3(0.3, 0.42, 0.6);
const CLOTH_ARM = new THREE.Vector3(0.27, 0.12, -0.12);
const DRAWN_BACK = new THREE.Vector3(-0.22, 0.62, -0.46);
const THROWN = new THREE.Vector3(0.56, 0.46, -0.16);
const CUPS = ['firstCup', 'secondCup', 'thirdCup'] as const;
/** Which way his elbows point. */
const RIGHT_ELBOW = new THREE.Vector3(-0.4, -0.8, 0.55);
const LEFT_ELBOW = new THREE.Vector3(-0.55, -0.6, -0.6);

const [shoulder, hand] = [new THREE.Vector3(), new THREE.Vector3()];

/** How far his free arm is drawn back, and how far it has thrown, each from 0 to 1. */
function getThrow(pose: ActorView['pose']): { back: number; thrown: number } {
    if (pose?.name !== 'spit') return { back: 0, thrown: 0 };
    const { progress } = pose;
    if (progress < 0) return { back: smooth(clamp((1 + progress) / 0.8)), thrown: 0 };
    const out = clamp(progress / 0.14);
    return { back: 1 - out, thrown: out * (1 - smooth(clamp((progress - 0.4) / 0.6))) };
}

/**
 * A waiter with a crab for a head. Everything below his collar is perfectly correct, and his tray stays level whatever
 * happens to the rest of him. The crab is another matter: it looks around, and snaps at the air when it is upset.
 */
export const createWaiter: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / WAITER_HEIGHT);
    body.add(figure);
    const material = createPaintedMaterial(createMaterial);
    const bones = createBones(figure, WAITER_BONES);
    const shapes = getWaiterShapes(model.color);
    addSkins(figure, bones, material, [
        { shape: shapes.body, castsShadow: true },
        { shape: shapes.small, castsShadow: false },
    ]);

    const { hips, chest, crab, tray, cloth } = bones;
    const { feet, update: stepOn } = createStepping(
        body,
        [
            { x: WAITER_FEET.x, z: WAITER_FEET.z, offset: 0 },
            { x: WAITER_FEET.x, z: -WAITER_FEET.z, offset: 0.5 },
        ],
        PACE,
    );
    const legs = (['right', 'left'] as const).map((side, index) => ({
        thigh: bones[`${side}Thigh`],
        shin: bones[`${side}Shin`],
        foot: bones[`${side}Foot`],
        ...{ at: feet[index]!, spot: WAITER_BONES[`${side}Thigh`].at },
        ...{ upper: WAITER_LEG.upper, lower: WAITER_LEG.lower },
    }));
    const bend: LegBend = { aside: 0, ahead: 0, knee: 0 };
    const rightArm = [bones.rightArm, bones.rightForearm] as const;
    const leftArm = [bones.leftArm, bones.leftForearm] as const;
    const arm = [WAITER_ARM.upper, WAITER_ARM.lower] as const;
    const shoulders = {
        right: new THREE.Vector3(...WAITER_BONES.rightArm.at),
        left: new THREE.Vector3(...WAITER_BONES.leftArm.at),
    };
    const held = new THREE.Quaternion();
    /** Keeps what a bone holds level, whatever those below it do. */
    const level = (bone: THREE.Bone) => {
        held.identity();
        for (let one = bone.parent; one && one !== figure; one = one.parent)
            held.premultiply(one.quaternion);
        bone.quaternion.copy(held.invert());
    };
    const seed = Math.random() * 100;
    // The cups come after the tray, and the cloth and the tails after him.
    const slide = createSpring(2.6, 0.18, 0.6);
    const trail = createSpring(1.7, 0.3, 1.1);
    const swing = createSpring(2, 0.25, 0.8);
    const cups = CUPS.map((name, index) => ({
        cup: bones[name],
        x: WAITER_BONES[name].at[0],
        index,
    }));
    const halves = (['right', 'left'] as const).map((name) => ({
        side: name === 'right' ? 1 : -1,
        ...{ tail: bones[`${name}Tail`], eye: bones[`${name}Eye`], legs: bones[`${name}Legs`] },
        ...{ claw: bones[`${name}Claw`], pincer: bones[`${name}Pincer`] },
    }));
    return {
        body,
        materials: [material],
        sway(clock, step, flash, pose) {
            const { phase, gait, ahead, aside } = stepOn(step, figure.scale.x);
            const { back, thrown } = getThrow(pose);
            const time = clock + seed;
            const breath = Math.sin(time * 1.5);
            const stride = Math.sin(phase);

            // Highest as his legs pass each other.
            const bob = 0.022 * Math.cos(phase * 2) * gait;
            hips.position.y = WAITER_BONES.hips.at[1] - 0.005 - 0.03 * gait + bob - 0.05 * flash;
            hips.rotation.set(0, -0.12 * Math.cos(phase) * gait, 0);
            // Chin up. He leans into nothing, and bows a little as he serves.
            chest.rotation.set(
                0.02 * stride * gait,
                0.16 * Math.cos(phase) * gait - 0.35 * back + 0.45 * thrown,
                0.05 - 0.02 * gait + 0.1 * back - 0.24 * thrown + 0.26 * flash,
            );
            for (const leg of legs) {
                const { foot, spot, at } = leg;
                reachWithLeg(
                    leg,
                    at.x - spot[0],
                    at.lift + WAITER_LEG.ankle - hips.position.y - spot[1],
                    at.z - spot[2],
                    bend,
                );
                setLeg(leg, bend);
                // Toes up as it comes forward, and down as it leaves.
                const roll = clamp(at.lift * 8) * (at.x > 0 ? 0.35 : -0.5) * Math.sign(ahead || 1);
                foot.rotation.z = bend.knee - bend.ahead + roll;
            }

            // The tray goes with him, but doesn't share in his steps.
            const lifted = 0.12 * back + 0.05 * thrown;
            hand.copy(TRAY);
            hand.y += lifted - bob + 0.012 * breath + 0.06 * flash;
            shoulder.copy(shoulders.right);
            tray.position.set(hand.x + 0.02, hand.y + 0.045, hand.z + 0.02);
            aimArm(rightArm, arm, shoulder, hand, RIGHT_ELBOW);
            level(tray);
            const spill = slide.update(0, 26 * (flash + 0.5 * thrown) + 1.4 * stride * gait, step);
            for (const { cup, x, index } of cups) {
                const wobble = Math.sin(clock * 31 + index * 2) * clamp(flash * 1.5) * 0.2;
                cup.rotation.set(wobble, 0, -0.35 * spill * (1 + index * 0.2));
                cup.position.x = x - 0.12 * spill;
            }

            hand.copy(CLOTH_ARM).lerp(DRAWN_BACK, back).lerp(THROWN, thrown);
            hand.y += 0.01 * breath;
            shoulder.copy(shoulders.left);
            aimArm(leftArm, arm, shoulder, hand, LEFT_ELBOW);
            level(cloth);
            const swung = swing.update(-0.12 * ahead, 9 * (thrown - back), step);
            // Along his forearm, but hanging straight down.
            cloth.rotateY(1.05 - 1.2 * back - 0.8 * thrown);
            cloth.rotateX(0.1 * Math.sin(phase) * gait - swung * 0.5);

            const flown = trail.update(0.09 * ahead + 0.25 * flash, 5 * back, step);
            for (const { side, tail } of halves)
                tail.rotation.set(
                    -side * (0.05 + 0.08 * gait) - 0.05 * aside,
                    0,
                    -clamp(0.12 + flown + 0.09 * side * stride * gait) * 1.1,
                );

            // It looks somewhere, stays there for a while, and then looks somewhere else.
            const glance = Math.floor(time * 0.55);
            const settled = smooth(clamp((time * 0.55 - glance) * 7));
            const look = mix(Math.sin((glance - 1) * 12.9898), Math.sin(glance * 12.9898), settled);
            const upset = Math.max(flash, back, 0.8 * thrown);
            crab.rotation.set(
                0.05 * Math.sin(time * 0.9) - 0.03 * stride * gait,
                (0.1 + look * 0.3) * (1 - upset) - chest.rotation.y,
                0.14 - 0.16 * thrown + 0.18 * back + 0.3 * flash,
            );
            crab.position.y = WAITER_BONES.crab.at[1] + 0.008 * breath;
            for (const { side, eye, claw, pincer, legs: some } of halves) {
                // Each has a mind of its own, until something happens.
                const own = Math.sin(time * 0.7 + side * 1.9) * 0.25 * (1 - upset);
                eye.rotation.set(side * (0.22 + 0.3 * upset) + own * 0.4, own, 0.02 - own * 0.3);
                const shrunk =
                    1 - 0.75 * flash - 0.8 * Math.exp(-(((time % 4.3) - 0.2) ** 2) * 200);
                eye.scale.y = shrunk;

                const wave = Math.sin(time * 1.1 + side * 0.8);
                claw.rotation.set(
                    side * (0.12 + 0.07 * wave + 0.35 * upset),
                    0,
                    -0.12 + 0.05 * wave + 0.25 * back - 0.55 * thrown + 0.25 * flash,
                );
                // A snap now and then, and many of them when it is hit.
                const snap = Math.max(0, Math.sin(time * 2.3 + side * 1.7)) ** 24;
                const chatter = upset * (0.5 + 0.5 * Math.sin(clock * 38 + side));
                pincer.rotation.x = -side * (0.5 - 0.62 * Math.max(snap, chatter));
                some.rotation.set(
                    side * (0.06 * Math.sin(time * 2.1 + side) - 0.3 * upset),
                    0.07 * Math.sin(time * 1.7 + side * 2),
                    0,
                );
            }
        },
    };
};
