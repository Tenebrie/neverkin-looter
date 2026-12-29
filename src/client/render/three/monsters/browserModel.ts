import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { slantBone } from './plantedLegs.ts';
import {
    addSkins,
    clamp,
    createBones,
    createPaintedMaterial,
    followWalk,
    mix,
    smooth,
} from './dockRig.ts';
import { BROWSER_BAGS, BROWSER_BONES, BROWSER_HEIGHT, getBrowserShapes } from './browserShapes.ts';

/** How an arm is turned: out to its side and forwards at the shoulder, and forwards and inwards at the elbow. */
interface ArmTurn {
    out: number;
    ahead: number;
    elbow: number;
    fold?: number;
}

const ARM = {
    carrying: { out: 0.62, ahead: 0.2, elbow: 0.95 },
    /** With nothing left to carry, it reaches for whatever is there. */
    reaching: { out: 0.12, ahead: 1.25, elbow: 0.35 },
    back: { out: 1.15, ahead: -0.5, elbow: 0.4 },
    struck: { out: 0.35, ahead: 1.5, elbow: 0.1 },
    raised: { out: 2.35, ahead: 0.25, elbow: 0.3 },
    spread: { out: 1.5, ahead: 0, elbow: 0.05 },
} satisfies Record<string, ArmTurn>;

/** How it stands in a shop window: one hand on its hip, and the other showing what is on offer. */
const DISPLAY: Record<'right' | 'left', ArmTurn> = {
    right: { out: 1.05, ahead: -0.2, elbow: 0.35, fold: 1.75 },
    left: { out: 0.4, ahead: -0.15, elbow: 0.4 },
};
/** It needs this many seconds without a step to go back to that. */
const TIME_TO_FREEZE = 2.4;

/** Makes `out` what is between the two, of which it may be one. In every frame, so nothing is made anew. */
function setBlend(out: Required<ArmTurn>, from: ArmTurn, to: ArmTurn, part: number): void {
    out.out = mix(from.out, to.out, part);
    out.ahead = mix(from.ahead, to.ahead, part);
    out.elbow = mix(from.elbow, to.elbow, part);
    out.fold = mix(from.fold ?? 0, to.fold ?? 0, part);
}

/** How far an arm is drawn back for a blow, and how far it has struck, each from 0 to 1. */
function getSwing(pose: ActorView['pose']): { back: number; struck: number } {
    if (pose?.name !== 'bagSwing') return { back: 0, struck: 0 };
    const { progress } = pose;
    if (progress < 0) return { back: smooth(clamp((1 + progress) / 0.7)), struck: 0 };
    const through = smooth(clamp(progress / 0.12));
    return { back: 1 - through, struck: through * (1 - smooth(clamp((progress - 0.3) / 0.6))) };
}

/** How far its arms are up, how far it has spun, and how far its arms stand out, each from 0 to 1. */
function getSale(pose: ActorView['pose']): { up: number; spun: number; spread: number } {
    if (pose?.name !== 'throwAway') return { up: 0, spun: 0, spread: 0 };
    const { progress } = pose;
    if (progress < 0) return { up: smooth(clamp((1 + progress) / 0.45)), spun: 0, spread: 0 };
    const spread = 1 - smooth(clamp((progress - 0.45) / 0.55));
    const opened = clamp(progress / 0.1);
    return { up: 1 - opened, spun: 1 - (1 - clamp(progress / 0.75)) ** 3, spread: spread * opened };
}

/**
 * A display figure that has come off its shelf. It has no legs, so it leans into the air and shoves its stand
 * along in jerks, while its bags swing behind. Left alone, it freezes as if it had never moved.
 */
export const createBrowser: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / BROWSER_HEIGHT);
    body.add(figure);
    const material = createPaintedMaterial(createMaterial);
    const bones = createBones(figure, BROWSER_BONES);
    const shapes = getBrowserShapes();
    addSkins(figure, bones, material, [
        { shape: shapes.body, castsShadow: true },
        { shape: shapes.small, castsShadow: false },
    ]);

    const { stand, hips, chest, head } = bones;
    const [right, left] = [
        { arm: bones.rightArm, elbow: bones.rightElbow, hand: bones.rightHand },
        { arm: bones.leftArm, elbow: bones.leftElbow, hand: bones.leftHand },
    ];
    const arms = [
        { ...right, side: 1, display: DISPLAY.right },
        { ...left, side: -1, display: DISPLAY.left },
    ];
    const turn: Required<ArmTurn> = { ...ARM.carrying, fold: 0 };
    const seed = Math.random() * 100;
    const walkOn = followWalk(body, 1.15);
    const held = new THREE.Quaternion();
    const swung = new THREE.Quaternion();
    const tilt = new THREE.Euler();
    /** Hangs a bag straight down whatever its arm does, but for how it swings. */
    const hang = (bag: THREE.Bone, ahead: number, out: number) => {
        held.identity();
        for (let one = bag.parent; one && one !== figure; one = one.parent)
            held.premultiply(one.quaternion);
        // It turns along with the figure, so only its lean is taken away.
        swung.setFromEuler(tilt.set(out, stand.rotation.y + hips.rotation.y * 0.8, ahead, 'YXZ'));
        bag.quaternion.copy(held.invert().multiply(swung));
    };
    /** How far its bags trail behind, which follows its pace. */
    let trail = 0;
    let emptied = 0;
    return {
        body,
        materials: [material],
        folds: { chest, head, arms: arms.map(({ arm }) => arm) },
        sway(clock, step, flash, pose, _health, _dress, state) {
            const { phase, gait, still } = walkOn(step);
            const { back, struck } = getSwing(pose);
            const { up, spun, spread } = getSale(pose);
            const busy = Math.max(back, struck, up, spread);
            const isEmpty = state === 'emptied';
            emptied += (Number(isEmpty) - emptied) * (1 - Math.exp(-step * 6));
            const frozen =
                smooth(clamp((still - TIME_TO_FREEZE) / 0.5)) * (1 - busy) * (1 - emptied);
            const awake = 1 - frozen;
            const isLeft = pose?.isLeft === true;
            const turned = (isLeft ? -1 : 1) * (0.95 * struck - 0.7 * back);

            // It throws its weight forwards, and the stand comes after with a scrape.
            const surge = Math.sin(phase);
            const lean = gait * (0.2 + 0.1 * surge) + awake * (0.24 + 0.12 * emptied);
            stand.position.x = -0.05 * surge * gait;
            stand.rotation.set(
                Math.cos(phase) * 0.045 * gait + Math.sin(clock * 38) * flash * 0.05,
                -spun * Math.PI * 2 + turned * 0.15 + Math.sin(phase * 0.5) * 0.1 * gait,
                -0.07 * gait * (1 + surge * 0.5) - 0.06 * struck + 0.06 * up + flash * 0.12,
            );
            // Its plate scrapes over the floor, and never into it.
            slantBone(stand);
            hips.rotation.set(0, turned * 0.35 + frozen * 0.12, -lean * 0.3);
            chest.rotation.set(
                Math.sin(clock * 1.3 + seed) * 0.03 * awake,
                turned * 0.6 - frozen * 0.35,
                -lean + 0.35 * up - 0.12 * struck + 0.1 * spread,
            );
            // Its face stays on whoever it looks at, with a tilt that is a little too far.
            const doubt = Math.sin(clock * 0.9 + seed);
            head.rotation.set(
                awake * smooth(clamp(doubt * 2 - 0.6)) * 0.35 + frozen * 0.12,
                -turned * 0.7 + frozen * 0.55 + awake * Math.sin(clock * 0.6 + seed) * 0.12,
                lean * 0.8 + 0.12 * awake + 0.3 * up + flash * 0.4,
            );

            for (const { arm, elbow, hand, side, display } of arms) {
                const strikes = isLeft === side < 0;
                setBlend(turn, ARM.carrying, ARM.reaching, emptied);
                setBlend(turn, turn, display, frozen);
                if (strikes) {
                    setBlend(turn, turn, ARM.back, back);
                    setBlend(turn, turn, ARM.struck, struck);
                }
                setBlend(turn, turn, ARM.raised, up);
                setBlend(turn, turn, ARM.spread, spread);
                const shake = Math.sin(clock * 34 + side) * 0.05 * up;
                arm.rotation.set(
                    -side * (turn.out + shake),
                    0,
                    turn.ahead + lean * 0.7 + side * surge * 0.09 * gait,
                );
                elbow.rotation.set(side * turn.fold, 0, turn.elbow + shake);
                hand.rotation.set(-side * 0.2, 0, 0.15 + emptied * 0.5 * (1 + 0.4 * surge));
            }

            trail += (gait - trail) * (1 - Math.exp(-step * 5));
            const sway = Math.sin(phase - 0.9) * 0.22 * gait + Math.sin(clock * 1.7) * 0.03 * awake;
            for (const [index, name] of BROWSER_BAGS.entries()) {
                const bag = bones[name];
                bag.scale.setScalar(isEmpty ? 0.0001 : 1);
                const side = name === 'leftBag' ? -1 : 1;
                const strikes = isLeft === side < 0;
                const flies = strikes ? 1.35 * struck - 0.7 * back : 0.2 * struck;
                hang(
                    bag,
                    flies - 0.4 * trail + sway * (1 + index * 0.25) + index * 0.06,
                    -side * (0.08 + 0.5 * up * Math.abs(Math.sin(clock * 9 + index))),
                );
            }
        },
    };
};
