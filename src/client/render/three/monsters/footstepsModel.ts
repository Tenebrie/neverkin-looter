import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { addSkins, clamp, createBones, createPaintedMaterial, smooth } from './dockRig.ts';
import {
    FOOTSTEPS_BONES,
    FOOTSTEPS_FEET,
    FOOTSTEPS_HEIGHT,
    FOOTSTEPS_LOOKS,
    getFootstepsShape,
    HEEL,
} from './footstepsShapes.ts';
import { createStepping } from './steppingFeet.ts';

const PACE = { stride: 1.15, carries: 0.5, lift: 0.16 };
/** How far its toe is ahead of the ball of the foot, on which it turns. */
const TOE = 0.22;
/** What a pair does while it waits, one after the other, for so many seconds each. */
const PASTIMES = ['stand', 'tap', 'tiptoe', 'twist'] as const;
const PASTIME_SECONDS = 1.7;

/** How far one shoe is drawn back, and how far it has kicked, each from 0 to 1. */
function getKick(pose: ActorView['pose']): { back: number; kicked: number } {
    if (pose?.name !== 'bagSwing') return { back: 0, kicked: 0 };
    const { progress } = pose;
    if (progress < 0) return { back: smooth(1 + progress), kicked: 0 };
    const out = clamp(progress / 0.1);
    return { back: 1 - out, kicked: smooth(out) * (1 - smooth(clamp((progress - 0.2) / 0.4))) };
}

/**
 * A pair of evening shoes with nobody in them: only the steps that somebody once heard. They walk as if whoever wears them
 * was in a hurry, tap when they have to wait, and kick.
 */
export const createFootsteps: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / FOOTSTEPS_HEIGHT);
    body.add(figure);
    const material = createPaintedMaterial(createMaterial);
    const bones = createBones(figure, FOOTSTEPS_BONES);
    const look = Math.floor(Math.random() * FOOTSTEPS_LOOKS.length);
    addSkins(figure, bones, material, [{ shape: getFootstepsShape(look), castsShadow: true }]);

    const { feet, update: stepOn } = createStepping(
        body,
        [
            { x: FOOTSTEPS_FEET.x, z: FOOTSTEPS_FEET.z, offset: 0 },
            { x: FOOTSTEPS_FEET.x, z: -FOOTSTEPS_FEET.z, offset: 0.5 },
        ],
        PACE,
    );
    const shoes = [
        { side: 1, shoe: bones.right, at: feet[0]!, offset: 0 },
        { side: -1, shoe: bones.left, at: feet[1]!, offset: 0.5 },
    ];
    const seed = Math.random() * 100;
    return {
        body,
        materials: [material],
        sway(clock, step, flash, pose) {
            const { phase, gait } = stepOn(step, figure.scale.x);
            const { back, kicked } = getKick(pose);
            const isLeft = pose?.isLeft === true;
            const turns = (clock + seed) / PASTIME_SECONDS;
            const pastime = PASTIMES[Math.floor(turns) % PASTIMES.length];
            const part = turns - Math.floor(turns);
            // In and out again, so that one flows into the next.
            const idle =
                smooth(clamp(Math.min(part, 1 - part) * 7)) *
                (1 - clamp(gait * 3)) *
                (1 - Math.max(back, kicked));
            for (const { side, shoe, at, offset } of shoes) {
                const share = phase / (Math.PI * 2) + offset;
                const own = share - Math.floor(share);
                const kicks = isLeft === side < 0;
                /** How far its heel is up, on the ball of the foot, and how far its toe is, on the heel. */
                let heel = 0;
                let toe = 0;
                if (gait > 0.05) {
                    // Off the ground heel first, and down on the heel again.
                    heel +=
                        0.75 *
                        smooth(clamp((own - 0.34) / 0.2)) *
                        (1 - smooth(clamp((own - 0.58) / 0.22))) *
                        gait;
                    toe += 0.5 * smooth(clamp((own - 0.74) / 0.16)) * gait;
                    toe += 0.5 * (1 - smooth(clamp(own / 0.12))) * gait;
                }
                if (pastime === 'tap' && side > 0)
                    toe += 0.42 * Math.abs(Math.sin(part * Math.PI * 5)) * idle;
                if (pastime === 'tiptoe')
                    heel += (0.62 + 0.05 * Math.sin(clock * 23 + side)) * idle;
                const twist = pastime === 'twist' ? Math.sin(part * Math.PI * 4) * 0.4 * idle : 0;
                if (kicks) {
                    heel += 0.9 * back;
                    toe += 0.95 * kicked;
                } else heel += 0.55 * Math.max(back, kicked);
                heel += 0.35 * flash;

                const yaw = at.yaw - side * (0.14 + 0.5 * flash) + twist;
                shoe.rotation.set(side * 0.35 * flash, yaw, toe - heel, 'YXZ');
                /** How much it turns around its toe or its heel on the floor, rather than in the air as it kicks. */
                const rolls = kicks ? 1 - Math.max(back, kicked) : 1;
                /** How far its toe or its heel would be in the floor. */
                const tilt = Math.sin(toe - heel);
                const deep = Math.max(TOE * -tilt, HEEL * tilt * clamp(at.lift * 6));
                // On its heel, the ball goes back and up around that, and on its toe, forward over that.
                const over = (TOE * (1 - Math.cos(heel)) - HEEL * (1 - Math.cos(toe))) * rolls;
                shoe.position.set(
                    at.x + over * Math.cos(yaw) + (kicks ? 0.42 * kicked - 0.24 * back : 0),
                    at.lift +
                        deep * rolls +
                        HEEL * Math.sin(toe) * (1 - clamp(at.lift * 6)) +
                        (kicks ? 0.3 * kicked + 0.1 * back : 0.05 * kicked) +
                        0.12 * flash,
                    at.z - over * Math.sin(yaw) + side * 0.06 * flash,
                );
            }
        },
    };
};
