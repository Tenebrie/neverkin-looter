import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { createSpring } from '../spring.ts';
import { bendLeg as aimLimb } from './boneSkin.ts';
import { addSkins, clamp, createBones, createPaintedMaterial, mix, smooth } from './dockRig.ts';
import { createStepping } from './steppingFeet.ts';
import {
    getWaiterShapes,
    WAITER_ARM,
    WAITER_BONES,
    WAITER_GRIP,
    WAITER_HEIGHT,
    WAITER_HIP,
    WAITER_LEG,
    WAITER_LEGS,
} from './waiterShapes.ts';

/** How he scuttles: short, quick steps, three legs at a time. */
const PACE = { stride: 1.25, carries: 0.56, lift: 0.11 };
/** How soon he turns his side to where he goes, and his front to whom he throws at, per second. */
const TURNS = { usual: 8, throwing: 24 };
/** How much he would rather go on with the side that he leads with than show more of his face. */
const STAYS = 0.5;
/** How much he would rather have his tray on the side away from whoever he serves, where it doesn't hide him from them. */
const KEEPS_TRAY = 0.2;
/** The most that he turns away from whoever he serves, so that they still see a waiter when he comes straight at them. */
const MOST_TURNED = 1.05;
/** How far around his eyes get on their stalks, to look at someone while he goes sideways. */
const EYES_TURN = 0.9;
/** Where his tray is, and the wrist of his free claw, as seen from his shell. */
const TRAY = new THREE.Vector3(...WAITER_BONES.tray.at);
const CLOTH_ARM = new THREE.Vector3(0.32, 0.34, -0.94);
const DRAWN_BACK = new THREE.Vector3(-0.2, 0.8, -0.8);
const THROWN = new THREE.Vector3(0.64, 0.48, -0.42);
/** How his free claw is turned there: around, and up. */
const CLAW = { rest: [0.35, 0.55], back: [1.2, 1.7], thrown: [-0.1, -0.25] } as const;
const CUPS = ['firstCup', 'secondCup', 'thirdCup'] as const;
/** Which way his elbows point. */
const RIGHT_ELBOW = new THREE.Vector3(-0.2, -0.7, 0.8);
const LEFT_ELBOW = new THREE.Vector3(-0.5, -0.9, -0.1);

const [shoulder, hand] = [new THREE.Vector3(), new THREE.Vector3()];

/** How far his free claw is drawn back, and how far it has thrown, each from 0 to 1. */
function getThrow(pose: ActorView['pose']): { back: number; thrown: number } {
    if (pose?.name !== 'spit') return { back: 0, thrown: 0 };
    const { progress } = pose;
    if (progress < 0) return { back: smooth(clamp((1 + progress) / 0.8)), thrown: 0 };
    const out = clamp(progress / 0.14);
    return { back: 1 - out, thrown: out * (1 - smooth(clamp((progress - 0.4) / 0.6))) };
}

const limitTurn = (turn: number) => Math.min(MOST_TURNED, Math.max(-MOST_TURNED, turn));
/** How little he wants to be turned that far, when he is turned like this now. */
const getPrice = (turn: number, turned: number) =>
    Math.abs(turn) + STAYS * Math.abs(turn - turned) + (turn > 0 ? KEEPS_TRAY : 0);

/** How far he turns in his body to go sideways, with the side ahead that is less of a turn, or that he leads with already. */
function turnSideways(ahead: number, aside: number, turned: number): number {
    const way = Math.atan2(ahead, aside);
    const right = limitTurn(way);
    const left = limitTurn(way > 0 ? way - Math.PI : way + Math.PI);
    return getPrice(right, turned) <= getPrice(left, turned) ? right : left;
}

/**
 * A crab who is a waiter. He goes sideways, with his eyes on whoever he serves, and faces them only to throw. His tray stays
 * level whatever happens to the rest of him, which is all that he is proud of.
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

    const { shell, moustache, tray, cloth, rightClaw, leftClaw } = bones;
    const { feet, update: stepOn } = createStepping(
        body,
        WAITER_LEGS.map(({ spot: [x, z], offset }) => ({ x, z, offset })),
        PACE,
    );
    const legs = WAITER_LEGS.map(({ name, side, hip, spot, outwards }, index) => ({
        limb: [bones[`${name}Thigh`], bones[`${name}Shin`]] as const,
        foot: bones[`${name}Foot`],
        ...{ at: feet[index]!, yaw: -side * outwards },
        hip: new THREE.Vector3(hip[0], WAITER_HIP, hip[1]),
        // Up and outwards, so that his knees are the highest part of his legs.
        knee: new THREE.Vector3(spot[0], 1, side * 0.75),
    }));
    const leg = [WAITER_LEG.upper, WAITER_LEG.lower] as const;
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
        z: WAITER_BONES[name].at[2],
        index,
    }));
    const halves = (['right', 'left'] as const).map((name) => ({
        side: name === 'right' ? 1 : -1,
        ...{ tail: bones[`${name}Tail`], eye: bones[`${name}Eye`] },
        pincer: bones[`${name}Pincer`],
    }));
    let turned = 0;
    return {
        body,
        materials: [material],
        sway(clock, step, flash, pose) {
            const { phase, gait, ahead, aside } = stepOn(step, figure.scale.x, turned);
            const { back, thrown } = getThrow(pose);
            const isThrowing = pose?.name === 'spit';
            const goal = isThrowing ? 0 : turnSideways(ahead, aside, turned) * smooth(clamp(gait));
            const soon = isThrowing ? TURNS.throwing : TURNS.usual;
            turned += (goal - turned) * (1 - Math.exp(-step * soon));
            figure.rotation.y = turned;
            /** How fast he goes to his right. */
            const along = ahead * Math.sin(turned) + aside * Math.cos(turned);

            const time = clock + seed;
            const breath = Math.sin(time * 1.5);
            const stride = Math.sin(phase);

            // Highest as his legs pass each other, and rocking from one three to the other.
            const bob = 0.03 * Math.cos(phase * 2) * gait;
            shell.position.y =
                WAITER_BONES.shell.at[1] - 0.03 * gait + bob + 0.008 * breath - 0.07 * flash;
            // Belly first. He bows as he serves.
            shell.rotation.set(
                0.07 * stride * gait + 0.02 * along,
                0.4 * thrown - 0.3 * back,
                0.13 + 0.1 * back - 0.3 * thrown + 0.24 * flash,
            );
            for (const { limb, foot, at, hip, knee, yaw } of legs) {
                hip.y = WAITER_HIP + shell.position.y - WAITER_BONES.shell.at[1];
                foot.position.set(at.x, at.lift + WAITER_LEG.ankle, at.z);
                // On the tips of his toes while it is in the air.
                foot.rotation.set(0, yaw + at.yaw, -clamp(at.lift * 6) * 0.7);
                hand.copy(foot.position);
                hand.y += 0.04;
                aimLimb(limb, leg, hip, hand, knee);
            }

            // The tray goes with him, but doesn't share in his steps.
            tray.position.copy(TRAY);
            tray.position.y += 0.08 * back + 0.04 * thrown - bob + 0.012 * breath + 0.06 * flash;
            hand.copy(tray.position);
            hand.y -= WAITER_GRIP;
            aimLimb(rightArm, arm, shoulder.copy(shoulders.right), hand, RIGHT_ELBOW);
            level(tray);
            level(rightClaw);
            rightClaw.rotateZ(Math.PI / 2);
            const spill = slide.update(0, 26 * (flash + 0.5 * thrown) + 1.4 * stride * gait, step);
            for (const { cup, z, index } of cups) {
                const wobble = Math.sin(clock * 31 + index * 2) * clamp(flash * 1.5) * 0.2;
                cup.rotation.set(0.35 * spill * (1 + index * 0.2), 0, wobble);
                cup.position.z = z - 0.12 * spill;
            }

            hand.copy(CLOTH_ARM).lerp(DRAWN_BACK, back).lerp(THROWN, thrown);
            hand.y += 0.01 * breath;
            aimLimb(leftArm, arm, shoulder.copy(shoulders.left), hand, LEFT_ELBOW);
            level(cloth);
            const swung = swing.update(-0.1 * along, 9 * (thrown - back), step);
            // Along his forearm, but hanging straight down.
            cloth.rotateY(1.05 + 0.3 * back - 1.1 * thrown);
            cloth.rotateX(0.1 * stride * gait - swung * 0.5);
            level(leftClaw);
            const { rest, back: drawn, thrown: out } = CLAW;
            leftClaw.rotateY(mix(mix(rest[0], drawn[0], back), out[0], thrown));
            leftClaw.rotateZ(
                mix(mix(rest[1] + 0.06 * Math.sin(time * 1.1), drawn[1], back), out[1], thrown) +
                    0.4 * flash,
            );

            const flown = trail.update(0.03 * Math.abs(along) + 0.25 * flash, 5 * back, step);
            for (const { side, tail } of halves)
                tail.rotation.set(
                    -side * (0.1 + 0.08 * gait) + 0.05 * along,
                    0,
                    -clamp(0.22 + flown + 0.06 * side * stride * gait) * 1.1,
                );

            // He looks somewhere, stays there for a while, and then looks somewhere else.
            const glance = Math.floor(time * 0.55);
            const settled = smooth(clamp((time * 0.55 - glance) * 7));
            const look = mix(Math.sin((glance - 1) * 12.9898), Math.sin(glance * 12.9898), settled);
            const upset = Math.max(flash, back, thrown);
            const watched = Math.min(EYES_TURN, Math.max(-EYES_TURN, -turned));
            for (const { side, eye, pincer } of halves) {
                // Each has a mind of its own, until something happens.
                const own = Math.sin(time * 0.7 + side * 1.9) * 0.25 * (1 - upset);
                eye.rotation.set(
                    side * (0.2 + 0.28 * upset) + own * 0.4,
                    own + look * 0.3 * (1 - upset) * (1 - gait) + watched,
                    -0.1 - own * 0.3,
                );
                eye.scale.y = 1 - 0.7 * flash - 0.7 * Math.exp(-(((time % 4.3) - 0.2) ** 2) * 200);
                // A snap now and then, and many of them when he is hit. The one under the tray only trembles.
                const snap = Math.max(0, Math.sin(time * 2.3)) ** 24;
                const chatter = upset * (0.5 + 0.5 * Math.sin(clock * 38 + side));
                const shut = side > 0 ? 0.3 * chatter : Math.max(snap, chatter);
                pincer.rotation.y = side * (0.32 - 0.5 * shut);
            }
            const chews = Math.max(0, Math.sin(time * 0.9)) ** 6;
            moustache.rotation.x = 0.07 * Math.sin(time * 9) * chews + 0.06 * stride * gait;
            moustache.position.y =
                WAITER_BONES.moustache.at[1] + 0.012 * Math.sin(time * 14) * chews + 0.03 * flash;
        },
    };
};
