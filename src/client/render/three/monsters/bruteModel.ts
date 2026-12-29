import * as THREE from 'three/webgpu';
import type { ActorView } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { addSkins, clamp, createBones, createPaintedMaterial, mix, smooth } from './dockRig.ts';
import { createLoosePlates } from './loosePlates.ts';
import { createPlantedLegs } from './plantedLegs.ts';
import { BRUTE_HEIGHT, PLATES, getBruteShapes } from './bruteShapes.ts';
import { followTurning } from './turningWeight.ts';

/** How his arms are turned: hanging, above his head, and on the ground in front of him. */
const ARM = {
    rest: { shoulder: 0.2, elbow: 0.35 },
    raised: { shoulder: 2.8, elbow: 0.25 },
    down: { shoulder: 1.35, elbow: 0.05 },
};

/** He stomps: slow, heavy steps, high for legs as short as his. */
const PACE = {
    ...{ stride: 1.65, carries: 0.58, lift: 0.17, tips: 1.2 },
    // Round on the spot, he puts one foot after the other, late, and further apart to stop himself.
    turns: { seconds: 0.22, twisted: 0.3, ahead: 0.6, braces: 0.4 },
};
/** How high the foot is that goes around with him in a swing, and how much his weight goes over the one that stands. */
const [SKIMS, LEANS] = [0.09, 0.075];
/** How far his soles are below the bones of his legs. */
const SOLE = 0.705;

/** How far both arms are up, and how far they are down on the ground, each from 0 to 1. */
function getSmash(pose: ActorView['pose']): { up: number; down: number } {
    if (pose?.name !== 'smash') return { up: 0, down: 0 };
    const { progress } = pose;
    if (progress < 0) {
        // The last moment is the blow itself.
        const fall = clamp((progress + 0.1) / 0.1) ** 2;
        return { up: smooth(clamp((1 + progress) / 0.5)) * (1 - fall), down: fall };
    }
    return { up: 0, down: 1 - smooth(clamp((progress - 0.35) / 0.65)) };
}

/** When he comes round, as parts of the wind-up and of the recovery: he draws back first, and then all of him goes. */
const ROUND = { goes: -0.1, done: 0.3, rises: 0.6 };

/** How far his arms are out, how far he has drawn back, and how much of the whole turn is done, each from 0 to 1. */
function getRound(pose: ActorView['pose']): { out: number; back: number; spun: number } {
    if (pose?.name !== 'swingRound') return { out: 0, back: 0, spun: 0 };
    const { progress } = pose;
    const { goes, done, rises } = ROUND;
    const gone = clamp((progress - goes) / (done - goes));
    // At its fastest as it lands.
    const spun = 1 - (1 - gone) ** 2;
    if (progress < 0) {
        const out = smooth(clamp((1 + progress) / 0.45));
        return { out, back: out * (1 - smooth(gone)), spun };
    }
    return { out: 1 - smooth(clamp((progress - done) / (rises - done))), back: 0, spun };
}

/**
 * Ballast: a huge worker grown into boiler plates, which drop off him as he loses health. The needle
 * of his gauge climbs with his temper, and with every plate that he loses he stoops a little more.
 */
export const createBrute: CreateShape = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / BRUTE_HEIGHT);
    body.add(figure);
    const material = createPaintedMaterial(createMaterial);
    const shapes = getBruteShapes(model.color);
    const bones = createBones(figure, shapes.spots);
    addSkins(figure, bones, material, [
        { shape: shapes.body, castsShadow: true },
        { shape: shapes.small, castsShadow: false },
    ]);
    const movePlates = createLoosePlates(
        body,
        Object.entries(PLATES).map(([name, falls]) => ({
            bone: bones[name as keyof typeof PLATES],
            falls,
        })),
    );

    const { hips, head, needle, leftLeg, rightLeg } = bones;
    const arms = [
        { arm: bones.leftArm, elbow: bones.leftElbow, side: -1 },
        { arm: bones.rightArm, elbow: bones.rightElbow, side: 1 },
    ];
    const hipsY = hips.position.y;
    const turnOn = followTurning(body);
    /** Which way he comes round: as he turned last. */
    let way = 1;
    const seed = Math.random() * 100;
    const pace = { ...PACE, isPlanted: false };
    const { legs, places, walk, stand } = createPlantedLegs(
        body,
        figure,
        [
            { bone: leftLeg, long: SOLE, offset: 0 },
            { bone: rightLeg, long: SOLE, offset: 0.5 },
        ],
        pace,
    );
    const aside = Math.abs(leftLeg.position.z);
    return {
        body,
        materials: [material],
        folds: { chest: hips, head, arms: arms.map(({ arm }) => arm) },
        sway(clock, step, flash, pose, health = 1) {
            const { up, down } = getSmash(pose);
            const { out, back, spun } = getRound(pose);
            const turned = way * (spun * Math.PI * 2 - 0.75 * back);
            // For the swing he draws one foot in under himself, and goes round on that with the other one.
            const isRound = spun > 0 && spun < 1;
            for (const [index, place] of places.entries()) {
                const side = index === 0 ? -1 : 1;
                const isPivot = side !== way;
                place.z = side * aside * (isPivot && out > 0.5 ? 0.1 : 1);
                place.raised = isRound && !isPivot ? SKIMS : 0;
            }
            // Otherwise both feet stay on the ground for a blow, from when it is about to fall.
            pace.isPlanted = isRound || Math.max(up, down) > 0.5;
            const { phase, gait, still } = walk(step, turned);
            /** How much further his left foot is off the ground than his right one, from -1 to 1. */
            const lifted = ((legs[0]?.foot.lift ?? 0) - (legs[1]?.foot.lift ?? 0)) / PACE.lift;
            const { lead, drag } = turnOn(step);
            if (out === 0 && Math.abs(drag) > 0.3) way = Math.sign(drag);
            /** A blow is planted, whatever he did before. */
            const loose = (1 - Math.max(up, down)) * (1 - out);
            const bare = 1 - health;
            const breath = Math.sin(clock * (1.4 + bare * 1.6) + seed);
            const swing = Math.sin(phase);

            // A stomping waddle, his weight over one leg and then the other.
            hips.position.y =
                hipsY + (Math.abs(Math.cos(phase)) - 0.6) * 0.07 * gait + up * 0.04 - down * 0.08;
            figure.rotation.y = turned;
            hips.rotation.set(
                Math.cos(phase) * 0.09 * gait +
                    Math.sin(clock * 45) * flash * 0.04 -
                    0.05 * drag * loose +
                    lifted * LEANS * (1 - gait),
                swing * 0.12 * gait + 0.3 * lead * loose,
                0.2 * up - 0.85 * down - 0.05 * gait - 0.12 * bare * (1 - up) + flash * 0.1,
            );
            hips.scale.set(1, 1 + breath * 0.012, 1 + breath * 0.018);

            for (const { arm, elbow, side } of arms) {
                const turn = (part: 'shoulder' | 'elbow') =>
                    mix(mix(ARM.rest[part], ARM.raised[part], up), ARM.down[part], down);
                // Out past his plates when they hang, and together for the blow. As he turns, his fists fly out and stay
                // behind, and swing on when he stops.
                const flung = Math.min(0.5, Math.abs(drag) * 0.14) * loose;
                arm.rotation.set(
                    side * (-0.12 + 0.3 * up + 0.28 * down - breath * 0.015 - flung - 1.3 * out),
                    -side * 0.35 * back * way,
                    turn('shoulder') * (1 - out) +
                        side * swing * 0.3 * gait +
                        up * Math.sin(clock * 30) * 0.02 -
                        side * 0.24 * drag * loose,
                );
                elbow.rotation.set(side * 0.1, 0, turn('elbow') * (1 - 0.7 * out));
            }

            // Standing about, he looks over one shoulder and the other. Bare, he hangs his head.
            const look = Math.sin(clock * 0.7 + seed) * 0.5 * clamp(still) * (1 - up) * (1 - down);
            head.rotation.set(
                0,
                look * loose - swing * 0.08 * gait + lead + 0.6 * back * way,
                0.05 + 0.35 * down - 0.2 * bare,
            );

            // The gauge climbs from calm to well past the red, and trembles there.
            const heat = Math.max(up, down, out);
            needle.rotation.y = 1 - bare * 0.7 - heat * 2.6 + Math.sin(clock * 50) * 0.08 * heat;

            stand();
            movePlates(step, health, clamp(flash + up * 0.5 + down * 0.5 + out * 0.5), clock);
        },
    };
};
