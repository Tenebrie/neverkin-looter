import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { createSpring } from '../spring.ts';
import { aimBone } from './boneSkin.ts';
import { addSkins, clamp, createBones, createPaintedMaterial, mix, smooth } from './dockRig.ts';
import {
    FLIPPER_NAMES,
    FLIPPERS,
    getSteamerTrunkShapes,
    STEAMER_TRUNK_BONES,
    STEAMER_TRUNK_HEIGHT,
} from './steamerTrunkShapes.ts';
import { createStepping } from './steppingFeet.ts';
import { followTurning } from './turningWeight.ts';

const PACE = { stride: 0.95, carries: 0.6, lift: 0.14 };
/** Left alone for this many seconds, it is luggage again. */
const TIME_TO_SHUT = 5;
/** How high the trunk is off the ground on its flippers, and shut. */
const STANDS = { awake: 0.22, shut: 0.015 };
/** How far its lid is open, in radians. */
const LID = { open: 2, peeking: 0.42 };
/** How far down in its trunk it is while that is shut, and how much of its size fits in there. */
const HIDES = { down: 0.3, size: 0.5, back: 0.16 };
const UP = new THREE.Vector3(0, 1, 0);

/** How far it has reared up, and how hard it has come down with its tusks, each from 0 to 1. */
function getBite(pose: ActorView['pose']): { up: number; down: number } {
    if (pose?.name !== 'rear') return { up: 0, down: 0 };
    const { progress } = pose;
    if (progress < 0) return { up: smooth(1 + progress), down: 0 };
    const struck = clamp(progress / 0.12);
    return { up: 1 - struck, down: struck * (1 - smooth(clamp((progress - 0.3) / 0.5))) };
}

/**
 * A trunk that was never collected, and the walrus who waits in it. Asleep it is only luggage, which now and then opens a
 * crack to see whether anyone has come. Awake it shuffles along on its flippers, and its lid claps with every step.
 */
export const createSteamerTrunk: CreateShape<PlainActorModel> = (
    model,
    _radius,
    createMaterial,
) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / STEAMER_TRUNK_HEIGHT);
    body.add(figure);
    const material = createPaintedMaterial(createMaterial);
    const bones = createBones(figure, STEAMER_TRUNK_BONES);
    const shapes = getSteamerTrunkShapes(model.color);
    addSkins(figure, bones, material, [
        { shape: shapes.body, castsShadow: true },
        { shape: shapes.small, castsShadow: false },
    ]);

    const { trunk, lid, walrus, head } = bones;
    const { feet, update: stepOn } = createStepping(
        body,
        FLIPPER_NAMES.map((name) => ({
            ...{ x: FLIPPERS[name].x, z: FLIPPERS[name].z },
            // Those across from each other go together.
            offset: name === 'frontRight' || name === 'hindLeft' ? 0 : 0.5,
        })),
        PACE,
    );
    const flippers = FLIPPER_NAMES.map((name, index) => ({
        at: feet[index]!,
        ...{ hand: bones[name], arm: bones[`${name}Arm`], from: FLIPPERS[name].from },
        isFront: name.startsWith('front'),
    }));
    const [reach, back] = [new THREE.Vector3(), new THREE.Quaternion()];
    const turnOn = followTurning(body);
    const seed = Math.random() * 100;
    const opening = createSpring(1.7, 0.33, 1.25);
    const clap = createSpring(3.2, 0.2, 0.5);
    /** It has only just been put here, and nobody has come yet. */
    let isAwake = false;
    let lastPhase = 0;
    return {
        body,
        materials: [material],
        sway(clock, step, flash, pose) {
            const { phase, gait, still } = stepOn(step, figure.scale.x);
            const { up, down } = getBite(pose);
            const { lead, legs, drag } = turnOn(step);
            if (pose !== undefined || flash > 0.05 || gait > 0.05) isAwake = true;
            else if (still > TIME_TO_SHUT) isAwake = false;
            const time = clock + seed;
            // Every now and then it looks whether someone has come for it.
            const peeks = isAwake ? 0 : smooth(clamp(Math.sin(time * 0.7) * 9 - 7.6));
            const open = opening.update(Number(isAwake), 0, step);
            const awake = clamp(open);

            const waddle = Math.sin(phase);
            const heave = Math.abs(Math.cos(phase));
            const breath = Math.sin(time * 1.4);
            trunk.position.set(
                -0.1 * up + 0.16 * down,
                mix(STANDS.shut, STANDS.awake, awake) +
                    0.06 * heave * gait +
                    0.1 * up -
                    0.05 * down,
                0,
            );
            trunk.rotation.set(
                0.1 * waddle * gait + 0.03 * drag,
                0.1 * Math.cos(phase) * gait + 0.6 * legs,
                0.03 * awake * Math.sin(phase * 2) * gait + 0.26 * up - 0.2 * down + 0.1 * flash,
            );

            // The lid claps each time that a pair of flippers comes down.
            const stepped = Math.floor(phase / Math.PI) !== Math.floor(lastPhase / Math.PI);
            lastPhase = phase;
            if (stepped && gait > 0.3) clap.velocity -= 3.2;
            const clapped = clap.update(0, 45 * (up - down) - 30 * flash, step);
            lid.rotation.z = Math.max(
                0,
                LID.open * Math.max(0, open) + clapped * awake + LID.peeking * peeks,
            );

            walrus.position.x = STEAMER_TRUNK_BONES.walrus.at[0] - HIDES.back * (1 - awake);
            walrus.position.y =
                STEAMER_TRUNK_BONES.walrus.at[1] -
                HIDES.down * (1 - awake) +
                0.14 * peeks +
                0.012 * breath;
            walrus.scale.setScalar(mix(HIDES.size, 1, awake) + 0.2 * peeks);
            // It turns in its trunk, which has to come along.
            walrus.rotation.set(-0.06 * waddle * gait, 0.4 * lead - 0.6 * legs, -0.05 * down);
            head.position.x =
                STEAMER_TRUNK_BONES.head.at[0] + 0.02 * breath - 0.06 * up + 0.2 * down;
            // It looks up, as everyone is taller, and somewhere else now and then.
            const glance = Math.floor(time * 0.45);
            const settled = smooth(clamp((time * 0.45 - glance) * 5));
            const look = mix(Math.sin((glance - 1) * 12.9898), Math.sin(glance * 12.9898), settled);
            head.rotation.set(
                0.1 * look * (1 - gait) - 0.08 * waddle * gait,
                0.45 * look * (1 - Math.max(gait, up, down)) + 0.6 * lead,
                0.3 + 0.03 * breath + 0.4 * up - 0.75 * down + 0.2 * flash,
            );

            const blink = Math.exp(-(((time % 4.7) - 0.2) ** 2) * 180);
            // Never quite open, as it hasn't slept well since it was left here.
            const shut = Math.max(0.3 - 0.22 * up, blink, 0.9 * flash, down);
            bones.rightEyelid.scale.y = shut;
            bones.leftEyelid.scale.y = shut;
            const worry = 0.12 * Math.sin(time * 0.8) + 0.25 * flash - 0.35 * down;
            bones.rightBrow.rotation.x = worry;
            bones.leftBrow.rotation.x = -worry;
            const raised = 0.02 * up + 0.015 * Math.sin(time * 0.6);
            bones.rightBrow.position.y = STEAMER_TRUNK_BONES.rightBrow.at[1] + raised;
            bones.leftBrow.position.y = bones.rightBrow.position.y;

            back.copy(trunk.quaternion).invert();
            for (const { hand, arm, from, isFront, at } of flippers) {
                const inside = 1 - smooth(clamp(open * 1.3));
                // Pulled in, they are under the trunk, where nobody sees them.
                const reared = isFront ? 0.28 * up : 0;
                hand.position.set(
                    mix(at.x, 0.4 * at.x, inside) + reared * 0.3,
                    at.lift + reared,
                    mix(at.z, 0.4 * at.z, inside),
                );
                const scale = Math.max(0.001, 1 - inside);
                hand.scale.setScalar(scale);
                hand.rotation.set(0, at.yaw, -at.lift * 2.4 + reared * 1.5);
                reach.copy(hand.position).setY(hand.position.y + 0.07);
                reach.sub(trunk.position).applyQuaternion(back).sub(from);
                arm.scale.set(Math.max(0.001, reach.length()) * scale, scale, scale);
                aimBone(arm, reach, UP);
            }
        },
    };
};
