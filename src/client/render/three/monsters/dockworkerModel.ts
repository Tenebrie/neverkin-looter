import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { addSkins, clamp, createBones, createPaintedMaterial, mix, smooth } from './dockRig.ts';
import { createPlantedLegs } from './plantedLegs.ts';
import { DOCKWORKER_BONES, DOCKWORKER_HEIGHT, getDockworkerShapes } from './dockworkerShapes.ts';

/** How his hook arm is turned at the shoulder and the elbow, and how the hook is rolled. */
const HOOK = {
    rest: { shoulder: 0.3, elbow: 0.8, roll: -Math.PI / 2 },
    raised: { shoulder: 2.55, elbow: 0.75, roll: 0 },
    struck: { shoulder: 1.5, elbow: 0.1, roll: -0.5 },
};

/** He limps, and hardly lifts his boots. */
const PACE = { stride: 1.2, carries: 0.52, lift: 0.11, tips: 1.8 };

/** How far the hook is up, and how far it has struck, each from 0 to 1. */
function getSwipe(pose: ActorView['pose']): { up: number; struck: number } {
    if (pose?.name !== 'swipe') return { up: 0, struck: 0 };
    const { progress } = pose;
    // Up early and held there, so that it is seen, and down in the last moment.
    if (progress < 0) {
        const fall = clamp((progress + 0.12) / 0.12) ** 2;
        return { up: smooth(clamp((1 + progress) / 0.5)) * (1 - fall), struck: fall };
    }
    return { up: 0, struck: 1 - smooth(clamp((progress - 0.35) / 0.65)) };
}

/**
 * A hunched dockworker whose arm has become a cargo hook. He limps along on its weight, nods off when
 * he stands still, and holds his lunch tin to his chest while he swings.
 */
export const createDockworker: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / DOCKWORKER_HEIGHT);
    body.add(figure);
    const material = createPaintedMaterial(createMaterial);
    const bones = createBones(figure, DOCKWORKER_BONES);
    const shapes = getDockworkerShapes(model.color);
    addSkins(figure, bones, material, [
        { shape: shapes.body, castsShadow: true },
        { shape: shapes.small, castsShadow: false },
    ]);

    const { hips, head, hat, hookArm, hookElbow, hook, arm, elbow, tin, leftLeg, rightLeg } = bones;
    const hipsY = hips.position.y;
    const hatY = hat.position.y;
    const seed = Math.random() * 100;
    const { walk, stand } = createPlantedLegs(
        body,
        figure,
        [
            // The leg on the side of the hook is late, and hurries.
            { bone: leftLeg, offset: 0 },
            { bone: rightLeg, offset: 0.44 },
        ],
        PACE,
    );
    return {
        body,
        materials: [material],
        folds: { chest: bones.hips, head: bones.head, arms: [bones.hookArm, bones.arm] },
        sway(clock, step, flash, pose) {
            const { phase, gait, still } = walk(step);
            const { up, struck } = getSwipe(pose);
            const busy = Math.max(up, struck);

            // A limp: he drops onto the side of the hook, and heaves himself off it again.
            const swing = Math.sin(phase);
            const breath = Math.sin(clock * 1.9 + seed);
            hips.position.y = hipsY + (Math.abs(Math.cos(phase)) - 0.6) * 0.045 * gait;
            hips.rotation.set(
                0.07 + Math.cos(phase) * 0.12 * gait,
                -0.55 * up + 0.7 * struck + swing * 0.1 * gait,
                -0.06 * gait + breath * 0.02 + 0.22 * up - 0.4 * struck + flash * 0.3,
            );

            // Left standing, he nods off: his head sinks, and jerks up again.
            const nap = (((clock + seed) / 5.5) % 1) * clamp((still - 1) / 1) * (1 - busy);
            const nod = smooth(clamp(nap / 0.8)) * (1 - clamp((nap - 0.85) / 0.05));
            head.rotation.set(
                nod * 0.2,
                hips.rotation.y * -0.6 + Math.sin(clock * 0.8 + seed) * 0.12,
                0.24 - nod * 0.6 + breath * 0.03 + up * 0.2 + struck * 0.25,
            );
            // His hat jumps when he is hit.
            hat.position.y = hatY + flash * 0.16;
            hat.rotation.z = 0.16 + flash * 0.4;
            hat.rotation.x = 0.1;

            const { rest, raised, struck: down } = HOOK;
            const pose3 = (part: 'shoulder' | 'elbow' | 'roll') =>
                mix(mix(rest[part], raised[part], up), down[part], struck);
            hookArm.rotation.set(
                -0.3 + 0.25 * up + 0.15 * struck,
                0,
                pose3('shoulder') - swing * 0.18 * gait + breath * 0.03,
            );
            // Bent further as he drops onto that side, as the hook would be in the floor otherwise.
            const drops = 0.06 + 0.14 * gait * (1 + Math.cos(phase));
            hookElbow.rotation.z = pose3('elbow') + drops * (1 - busy);
            hook.rotation.y = pose3('roll');

            // The tin swings from his hand, and goes to his chest when there is trouble.
            const guard = Math.max(busy, clamp(flash));
            arm.rotation.set(0.22 - 0.75 * guard, 0, mix(0.1 + swing * 0.35 * gait, 0.45, guard));
            elbow.rotation.z = mix(0.35, 1.75, guard);
            tin.rotation.set(
                -arm.rotation.x,
                0,
                -arm.rotation.z -
                    elbow.rotation.z -
                    hips.rotation.z +
                    Math.sin(phase - 0.7) * 0.35 * gait +
                    Math.sin(clock * 2.3 + seed) * 0.05,
            );
            stand();
        },
    };
};
