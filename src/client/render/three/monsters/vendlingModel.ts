import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { createPlantedLegs } from './plantedLegs.ts';
import { addSkins, clamp, createBones, createPaintedMaterial, smooth } from './dockRig.ts';
import { VENDLING_BONES, VENDLING_HEIGHT, getVendlingShapes } from './vendlingShapes.ts';

/** It leans back by this much to look at people, who are all taller, in radians. */
const LOOKS_UP = 0.3;
/** How far its lids reach when it is wide awake, as a share of its window. */
const OPEN = 0.13;

/** How far its eye is shut, how much it shakes, and how far it has hopped as the tin drops, each from 0 to 1. */
function getVending(pose: ActorView['pose']): { shut: number; shake: number; clunk: number } {
    if (pose?.name !== 'vend') return { shut: 0, shake: 0, clunk: 0 };
    const { progress } = pose;
    if (progress < 0) {
        const part = 1 + progress;
        // It rumbles harder and harder, and once in the middle something gets stuck.
        const isStuck = part > 0.5 && part < 0.62;
        return {
            shut: smooth(clamp(part / 0.12)),
            shake: isStuck ? 0 : 0.3 + 0.7 * part,
            clunk: 0,
        };
    }
    return {
        shut: 1 - smooth(clamp((progress - 0.35) / 0.3)),
        shake: 0,
        clunk: Math.exp(-progress * 7) * Math.cos(progress * 16),
    };
}

/** Tiny steps, as a penguin takes them. */
const PACE = { stride: 0.82, carries: 0.5, lift: 0.09, tips: 3 };
/** How far its soles are below the bones of its legs. */
const SOLE = 0.303;

/** How far it leans back before it spits, and forwards as it does. */
function getSpit(pose: ActorView['pose']): number {
    if (pose?.name !== 'spit') return 0;
    const { progress } = pose;
    return progress < 0 ? 0.3 * smooth(1 + progress) : -0.34 * Math.exp(-progress * 5);
}

/**
 * A vending machine that waddles like a penguin, looks around with its one eye, and shuts it to give someone a tin.
 * The tin on its head never quite falls off.
 */
export const createVendling: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / VENDLING_HEIGHT);
    body.add(figure);
    const material = createPaintedMaterial(createMaterial);
    const bones = createBones(figure, VENDLING_BONES);
    const shapes = getVendlingShapes(model.color);
    addSkins(figure, bones, material, [
        { shape: shapes.body, castsShadow: true },
        { shape: shapes.small, castsShadow: false },
    ]);

    const { pupil, upperLid, lowerLid, hat, hatch } = bones;
    const { body: at, pupil: eye } = VENDLING_BONES;
    const seed = Math.random() * 100;
    const { walk, stand } = createPlantedLegs(
        body,
        figure,
        [
            { bone: bones.rightLeg, long: SOLE, offset: 0 },
            { bone: bones.leftLeg, long: SOLE, offset: 0.5 },
        ],
        PACE,
    );
    let hatLean = 0;
    let hatSpeed = 0;
    return {
        body,
        materials: [material],
        folds: { chest: bones.body, arms: [bones.rightFlipper, bones.leftFlipper], share: 0.7 },
        sway(clock, step, flash, pose) {
            const { phase, gait } = walk(step);
            const { shut, shake, clunk } = getVending(pose);
            const spit = getSpit(pose);
            const time = clock + seed;
            const rattle = Math.sin(clock * 58) * shake;
            const sway = Math.sin(phase) * 0.19 * gait;
            const breath = Math.sin(time * 1.8) * 0.012;

            const hop = Math.abs(Math.sin(phase)) * 0.05 * gait + Math.max(0, clunk) * 0.09;
            bones.body.position.set(rattle * 0.012, at.at[1] + hop, rattle * 0.02);
            bones.body.rotation.set(
                sway + rattle * 0.03,
                Math.cos(phase) * 0.12 * gait,
                LOOKS_UP - 0.12 * gait + spit + 0.16 * flash + 0.1 * Math.max(0, clunk),
            );
            const squash = 1 + breath - 0.07 * clunk;
            bones.body.scale.set(2 - squash, squash, 2 - squash);

            // It looks somewhere, stays there for a while, and then looks somewhere else.
            const glance = Math.floor(time * 0.7);
            const settled = smooth(clamp((time * 0.7 - glance) * 6));
            const lookAt = (index: number) => Math.sin(index * 12.9898) * (1 - 0.7 * gait);
            const look = lookAt(glance - 1) + (lookAt(glance) - lookAt(glance - 1)) * settled;
            pupil.position.set(
                eye.at[0],
                eye.at[1] + 0.025 * Math.sin(glance * 4.1) - 0.02 * gait,
                eye.at[2] + 0.055 * look,
            );
            // Wide when it is hit, or about to spit.
            pupil.scale.setScalar(1 - 0.35 * flash - 0.3 * Math.max(0, spit));
            const blink = Math.exp(-(((time % 3.7) - 0.15) ** 2) * 260);
            const lids = OPEN + (1.06 - OPEN) * Math.max(shut, blink, 0.45 * flash);
            upperLid.scale.y = lids;
            lowerLid.scale.y = lids * 0.98;
            // As wide as its window is where they have got to.
            const wide = Math.sqrt(1 - (1 - Math.min(1, lids)) ** 2);
            upperLid.scale.z = wide;
            lowerLid.scale.z = wide;

            for (const [side, flipper] of [
                [1, bones.rightFlipper],
                [-1, bones.leftFlipper],
            ] as const) {
                const turn = phase + (side > 0 ? 0 : Math.PI);
                const spread = 0.12 + 0.4 * gait + 0.55 * shut + 0.5 * flash + breath * 4;
                flipper.rotation.set(
                    -side * (spread + Math.sin(phase * 2) * 0.12 * gait) - sway * 0.5,
                    0,
                    Math.cos(turn) * 0.25 * gait + rattle * 0.1,
                );
            }
            hatch.rotation.z = Math.max(0, clunk) * 0.6;

            // The tin on its head comes after the rest of it.
            const wanted = -sway * 1.2 - rattle * 0.12 + clunk * 0.35 + flash * 0.4;
            hatSpeed += ((wanted - hatLean) * 160 - hatSpeed * 7) * Math.min(step, 0.03);
            hatLean += hatSpeed * Math.min(step, 0.03);
            hat.rotation.set(hatLean, clock * 0.05 + seed, -0.08 - LOOKS_UP * 0.7 - spit * 0.8);
            hat.position.y = VENDLING_BONES.hat.at[1] + Math.max(0, clunk) * 0.12;
            stand();
        },
    };
};
