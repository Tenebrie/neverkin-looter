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
import {
    DIVA_BONES,
    DIVA_HEIGHT,
    getDivaShapes,
    getHemTurn,
    HEM_ARMS,
    WAIST,
} from './divaShapes.ts';

/** Seconds from one beat to the next, and of a bar, as in `beat.ts`. */
const BEAT = 0.5;
const BAR = BEAT * 4;

/** How an arm is held: out to its side, forwards, and how far the elbow and the wrist bend. */
interface ArmTurn {
    out: number;
    ahead: number;
    elbow: number;
    wrist: number;
}
const HELD: ArmTurn = { out: 0.55, ahead: 0.5, elbow: 1.35, wrist: 0.4 };
const RAISED: ArmTurn = { out: 2.1, ahead: 0.35, elbow: 0.55, wrist: -0.5 };
const LOWERED: ArmTurn = { out: 1.05, ahead: 0.3, elbow: 0.25, wrist: -0.6 };
const GIVING: ArmTurn = { out: 1.25, ahead: 1.05, elbow: 0.35, wrist: -0.3 };

/** Makes `out` what is between the two, of which it may be one. In every frame, so nothing is made anew. */
function setBlend(out: ArmTurn, from: ArmTurn, to: ArmTurn, part: number): void {
    out.out = mix(from.out, to.out, part);
    out.ahead = mix(from.ahead, to.ahead, part);
    out.elbow = mix(from.elbow, to.elbow, part);
    out.wrist = mix(from.wrist, to.wrist, part);
}

/** Goes from 0 to 1 and back within a beat, sharply at first. */
const pulse = (clock: number, every: number) => {
    const part = (clock % every) / every;
    return (1 - part) ** 2;
};

type Act = 'rest' | 'conduct' | 'sing' | 'dance';
const getAct = (pose: ActorView['pose']): Act =>
    pose?.name === 'conduct' || pose?.name === 'sing' || pose?.name === 'dance'
        ? pose.name
        : 'rest';

/**
 * The Fountain Diva: slow and grand from the waist up, while the hands of her gown never quite keep still. She conducts
 * the fountain, leans back to sing, and dances on all of her hands.
 */
export const createDiva: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / DIVA_HEIGHT);
    body.add(figure);
    const material = createPaintedMaterial(createMaterial);
    const bones = createBones(figure, DIVA_BONES);
    const shapes = getDivaShapes();
    addSkins(figure, bones, material, [
        { shape: shapes.body, castsShadow: true },
        { shape: shapes.small, castsShadow: false },
    ]);
    const { waist, gown, chest, head, crown } = bones;
    const gownY = gown.position.y;
    const hem = Array.from({ length: HEM_ARMS }, (_, index) => {
        const bone = bones[`hem${index}`]!;
        return { bone, rest: bone.quaternion.clone(), turn: getHemTurn(index) };
    });
    const lift = new THREE.Quaternion();
    const axis = new THREE.Vector3(0, 0, 1);
    const walkOn = followWalk(body, 3.4);
    /** How much she does each of these, so that one flows into the next. */
    const share = { conduct: 0, sing: 0, dance: 0, risen: 0 };
    let turned = 0;
    const arms = [
        { side: 1, arm: bones.rightArm, elbow: bones.rightElbow, hand: bones.rightHand },
        { side: -1, arm: bones.leftArm, elbow: bones.leftElbow, hand: bones.leftHand },
    ];
    const [turn, high] = [{ ...HELD }, { ...HELD }];
    return {
        body,
        materials: [material],
        sway(clock, step, flash, pose, _health, _dress, state) {
            const act = getAct(pose);
            const soon = 1 - Math.exp(-step * 3.5);
            for (const name of ['conduct', 'sing', 'dance'] as const)
                share[name] += (Number(act === name) - share[name]) * soon;
            share.risen += (Number(state === 'dancing') - share.risen) * soon * 0.5;
            const { phase, gait } = walkOn(step);
            const { conduct, sing, dance } = share;
            const calm = Math.sin((clock / BAR) * Math.PI);
            const beat = pulse(clock, BEAT);
            // In the last bar of a phrase she opens her gown, and turns once around.
            const progress = pose?.name === 'dance' ? pose.progress : 0;
            const opening = smooth(clamp((progress - 0.74) / 0.16)) * dance;
            const spin = smooth(clamp((progress - 0.88) / 0.12));
            turned = spin * Math.PI * 2;
            // The same at the end of a verse, without turning.
            const verse = pose?.name === 'conduct' ? pose.progress : 0;
            const slap = clamp((verse - 0.72) / 0.14) * (1 - clamp((verse - 0.915) / 0.02));
            const opened = Math.max(
                opening * (1 - clamp((progress - 0.985) / 0.015)),
                smooth(slap),
            );

            waist.position.y = WAIST + 0.05 * calm + 0.16 * share.risen - 0.05 * beat * dance;
            waist.rotation.set(0.05 * Math.sin(phase) * gait, turned, -0.05 * gait);
            // Her hands stay on the floor on all sides of her.
            slantBone(waist);
            gown.rotation.set(0, Math.sin(clock * 0.7) * 0.06, 0);
            gown.position.y = gownY - Math.min(0, waist.position.y - WAIST);
            chest.rotation.set(
                0.06 * Math.sin((clock / BAR) * Math.PI) * (1 + dance),
                0.12 * Math.sin((clock / (BAR * 2)) * Math.PI * 2),
                0.04 + 0.2 * sing - 0.1 * conduct * beat + flash * 0.05,
            );
            head.rotation.set(
                0.1 * Math.sin(clock * 0.8),
                0.16 * Math.sin(clock * 0.55),
                0.06 + 0.32 * sing + 0.05 * beat * sing - 0.1 * conduct,
            );
            // The neon hums with the beat rather than flickers.
            crown.rotation.set(0.06 * Math.sin(clock * 0.9), 0, 0);
            crown.scale.setScalar(1 + 0.05 * beat);

            for (const { side, arm, elbow, hand } of arms) {
                // One hand up and the other down, from one bar to the next.
                const up = 0.5 + 0.5 * side * Math.sin((clock / (BAR * 2)) * Math.PI * 2);
                setBlend(high, LOWERED, RAISED, smooth(up));
                setBlend(turn, HELD, high, conduct);
                setBlend(turn, turn, GIVING, sing);
                setBlend(turn, turn, high, dance);
                setBlend(turn, turn, RAISED, opened * 0.8);
                arm.rotation.set(-side * turn.out, 0, turn.ahead + 0.05 * calm);
                elbow.rotation.set(-side * 0.1, 0, turn.elbow + 0.08 * beat * conduct);
                hand.rotation.set(0, 0, turn.wrist + 0.12 * Math.sin(clock * 1.9 + side));
            }

            for (const [index, { bone, rest, turn: way }] of hem.entries()) {
                // They walk like the legs of something with twelve of them, and otherwise drum the floor by turns.
                const walking = Math.max(0, Math.sin(phase + index * Math.PI * 0.83)) * gait;
                const drumming = Math.max(0, Math.sin(clock * 2.1 + way * 3)) ** 4 * 0.12;
                const raised = 0.42 * walking + drumming + 1.25 * opened;
                bone.quaternion.copy(rest).multiply(lift.setFromAxisAngle(axis, raised));
            }
        },
    };
};
