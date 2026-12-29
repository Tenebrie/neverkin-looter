import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import type { LegBend } from '../legs.ts';
import { bendLeg, reachWithLeg } from '../legs.ts';
import { createSpring } from '../spring.ts';
import { addSkins, clamp, createBones, createPaintedMaterial, smooth } from './dockRig.ts';
import {
    COUPLE_BONES,
    COUPLE_FEET,
    COUPLE_HEIGHT,
    COUPLE_LEG,
    COUPLE_TAILS,
    COUPLE_WAIST,
    getCoupleShapes,
} from './coupleShapes.ts';
import { createStepping } from './steppingFeet.ts';

/** Three steps to a bar, and two bars to a turn. */
const PACE = { stride: 1.3, carries: 0.4, lift: 0.1 };
const STRIDES_IN_TURN = 3;
const UP = new THREE.Vector3(0, 1, 0);
/** How fast they turn on the spot while nobody asks anything of them, in radians a second. */
const DREAMING = 0.75;
/** A bar while they dream, in seconds. */
const BAR = 1.8;
/** How far they turn back before they whirl, and how far they whirl, in radians. */
const WHIRL = { back: 0.7, turns: Math.PI * 2 };

/** How far they have drawn back, how far they have whirled, and how far that lifts the gown, each from 0 to 1. */
function getWhirl(pose: ActorView['pose']): { back: number; whirled: number; flung: number } {
    if (pose?.name !== 'bagSwing') return { back: 0, whirled: 0, flung: 0 };
    const { progress } = pose;
    if (progress < 0) return { back: smooth(1 + progress), whirled: 0, flung: 0 };
    const part = clamp(progress / 0.85);
    return {
        back: 1 - smooth(clamp(progress / 0.12)),
        whirled: 1 - (1 - part) ** 2.4,
        flung: clamp(progress / 0.08) * (1 - smooth(clamp((progress - 0.25) / 0.6))),
    };
}

/**
 * A lady and a gentleman who are one creature, as they always moved together. They never walk: they waltz, turning as they
 * go, and when nobody is near they waltz on the spot. The faster they turn, the further her gown and his tails fly out.
 */
export const createCouple: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / COUPLE_HEIGHT);
    body.add(figure);
    const material = createPaintedMaterial(createMaterial);
    const bones = createBones(figure, COUPLE_BONES);
    const shapes = getCoupleShapes(model.color);
    addSkins(figure, bones, material, [
        { shape: shapes.body, castsShadow: true },
        { shape: shapes.small, castsShadow: false },
    ]);

    const { turn, pair, hem, lady, gentleman, hands } = bones;
    const { feet, update: stepOn } = createStepping(
        body,
        [
            { x: COUPLE_FEET.x, z: COUPLE_FEET.z, offset: 0 },
            { x: COUPLE_FEET.x, z: -COUPLE_FEET.z, offset: 0.5 },
        ],
        PACE,
    );
    const legs = (['right', 'left'] as const).map((side, index) => ({
        thigh: bones[`${side}Thigh`],
        shin: bones[`${side}Shin`],
        foot: bones[`${side}Foot`],
        ...{ at: feet[index]!, spot: COUPLE_BONES[`${side}Thigh`].at },
        ...{ upper: COUPLE_LEG.upper, lower: COUPLE_LEG.lower },
    }));
    const bend: LegBend = { aside: 0, ahead: 0, knee: 0 };
    const tails = COUPLE_TAILS.map(([name]) => ({
        bone: bones[name],
        rest: bones[name].quaternion.clone(),
    }));
    const [lift, droop] = [new THREE.Quaternion(), new THREE.Quaternion()];
    const axis = new THREE.Vector3(0, 0, 1);
    const seed = Math.random() * 100;
    // The gown comes after the dancers: up as they turn, and around behind them.
    const flare = createSpring(1.5, 0.35, 1.3);
    const twist = createSpring(1.2, 0.3, 0.7);
    const recoil = createSpring(2.2, 0.25, 0.5);
    let danced = seed;
    let before: number | undefined;
    let lastPhase: number | undefined;
    /** How far the last whirl got, as they go on from there. */
    let whirledBefore = 0;
    return {
        body,
        materials: [material],
        sway(clock, step, flash, pose) {
            const { back, whirled, flung } = getWhirl(pose);
            if (whirled < whirledBefore) danced += whirledBefore * WHIRL.turns;
            whirledBefore = whirled;
            const turned = danced + whirled * WHIRL.turns - back * WHIRL.back;
            turn.rotation.y = turned;
            const { phase, gait } = stepOn(step, figure.scale.x, turned);
            danced += (phase - (lastPhase ?? phase)) / STRIDES_IN_TURN;
            danced += DREAMING * (1 - gait) * step;
            lastPhase = phase;
            const speed = step > 0 ? (turned - (before ?? turned)) / step : 0;
            before = turned;

            // Down on the first step, and up on the second and third.
            const beat = gait > 0.3 ? (phase * 2) / 3 : ((clock + seed) / BAR) * Math.PI * 2;
            const rise = 0.5 - 0.5 * Math.cos(beat);
            const swayed = Math.sin(beat * 0.5);
            const jolt = recoil.update(0, 30 * flash, step);
            pair.position.y =
                COUPLE_WAIST -
                0.05 -
                // Lower as they go, for legs that have to reach the floor behind them.
                0.04 * gait +
                0.055 * rise * (0.5 + 0.5 * gait) -
                0.06 * back +
                0.05 * flung -
                0.06 * flash;
            pair.rotation.set(0.09 * swayed + 0.12 * jolt, 0, 0.03 * Math.sin(beat) + 0.1 * jolt);

            const whirl = Math.min(1.3, Math.abs(speed) / 9);
            const flown = flare.update(
                0.12 + 0.55 * Math.min(1, whirl * 1.6) + 0.5 * flung,
                0,
                step,
            );
            const behind = twist.update(
                -Math.sign(speed) * Math.min(0.5, Math.abs(speed) * 0.06),
                0,
                step,
            );
            const wide = 0.9 + 0.36 * flown;
            hem.scale.set(wide, 1, wide);
            hem.position.y =
                COUPLE_BONES.hem.at[1] -
                (pair.position.y - COUPLE_WAIST) +
                0.02 +
                0.2 * Math.max(0, flown - 0.15);
            // It sways like a bell, never quite level.
            hem.rotation.set(
                0.05 * Math.sin(beat - 0.8) - pair.rotation.x,
                behind,
                0.05 * Math.cos(beat - 0.8) * (0.4 + gait) - pair.rotation.z,
            );

            // She leans back over his arm, further as they turn.
            const leans = 0.16 + 0.1 * Math.min(1, whirl * 2) + 0.12 * flung;
            lady.rotation.set(-0.06 * swayed, 0, leans);
            bones.ladyHead.rotation.set(
                0.1 * swayed,
                0.3 * Math.sin((clock + seed) * 0.4) + 0.5 * flash,
                0.16 - 0.35 * flung + 0.25 * flash,
            );
            gentleman.rotation.set(-0.04 * swayed, 0, -0.03 - 0.08 * flung);
            bones.gentlemanHead.rotation.set(0.06 * swayed, -0.5 * flash, 0.05 - 0.3 * flash);
            const drift = 0.05 * Math.sin((clock + seed) * 1.7);
            bones.ladyCoral.rotation.set(
                drift,
                behind * 0.35,
                0.05 * Math.sin((clock + seed) * 1.3) - 0.1 * flung,
            );
            bones.gentlemanCoral.rotation.set(-drift, behind * 0.35, 0);
            hands.rotation.set(-0.1 * rise - 0.12 * swayed - 0.2 * flung + 0.2 * back, 0, 0);

            for (const { bone, rest } of tails)
                bone.quaternion
                    .copy(rest)
                    .multiply(lift.setFromAxisAngle(axis, 0.06 + 0.75 * Math.max(0, flown)));

            for (const leg of legs) {
                const { foot, spot, at } = leg;
                leg.thigh.position.y = pair.position.y;
                reachWithLeg(
                    leg,
                    // His knees bend the way he looks, which is back.
                    spot[0] - at.x,
                    at.lift + COUPLE_LEG.ankle - pair.position.y,
                    at.z - spot[2],
                    bend,
                );
                bend.ahead *= -1;
                bend.knee *= -1;
                bendLeg(leg, bend);
                // Flat, and turned as it was put down while they whirl above it.
                foot.quaternion
                    .copy(leg.thigh.quaternion)
                    .multiply(leg.shin.quaternion)
                    .invert()
                    .multiply(lift.setFromAxisAngle(UP, at.yaw))
                    .multiply(droop.setFromAxisAngle(axis, clamp(at.lift * 3) * 0.6));
            }
        },
    };
};
