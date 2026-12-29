import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { ramp } from '../loftShapes.ts';
import { addShine, createBoneFigure, createPace } from './boneFigure.ts';
import { slantBone } from './plantedLegs.ts';
import { RIMELING_BONES, getRimelingShapes } from './rimelingShapes.ts';

/** The height that its shapes were made for. */
const MADE_FOR = 1.3;
/** How far its foam reaches below itself. */
const FOAM = 0.02;
/** How far it goes between one surge and the next. */
const SURGE = 1.5;
/** How far its arm turns, in radians from where it hangs: up behind its head, and down in front. */
const ARM = { up: 2.75, down: 0.75 };

/** How far its arm has risen, how far it has come down, both from 0 to 1. */
function getSwipe(pose: ActorView['pose']): { up: number; down: number } {
    if (pose?.name !== 'swipe') return { up: 0, down: 0 };
    const { progress } = pose;
    if (progress < 0) return { up: ramp(1 + progress, 0, 0.6), down: 0 };
    const fall = ramp(progress, 0, 0.14);
    return { up: 1 - fall, down: fall * (1 - ramp(progress, 0.4, 1)) };
}

/**
 * Cold deep water that stood up, with a fish frozen inside. It surges along like a wave, sloshes when
 * it stops, and strikes by raising an arm of water that takes its height from the rest of it.
 */
export const createRimeling: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const material = createMaterial(0xffffff);
    // Ice shines more than skin or wood.
    material.roughness = 0.35;
    const glow = addShine(material, model.color);
    const { figure, bones } = createBoneFigure(RIMELING_BONES, getRimelingShapes(), material);
    const size = model.height / MADE_FOR;
    figure.scale.setScalar(size);
    const body = new THREE.Group();
    body.add(figure);

    const { splash, column, crest, fish, fishTail, arm, hand, stump } = bones;
    const fishAt = fish.position.clone();
    const getPace = createPace(SURGE * size);
    const seed = Math.random() * 100;
    return {
        body,
        materials: [material],
        folds: { chest: column, head: crest, arms: [arm] },
        sway(clock, step, flash, pose) {
            const { speed, phase } = getPace(body.position, step);
            const gait = Math.min(1, speed / 1.5);
            const time = clock + seed;
            const { up, down } = getSwipe(pose);

            // It gathers itself, and falls forwards over its own foot, like a wave.
            const surge = Math.sin(phase) * gait;
            const slosh = Math.sin(time * 1.9) * (1 - gait);
            const jolt = flash * Math.sin(clock * 40);
            const tall = 1 + 0.07 * surge + 0.02 * slosh - 0.1 * up - 0.14 * down;
            const wide = 1 / Math.sqrt(tall);
            column.scale.set(wide, tall, wide);
            column.rotation.set(
                0.05 * slosh - 0.2 * up + 0.1 * down + 0.12 * jolt,
                0.16 * Math.sin(time * 1.3) * (1 - gait) + 0.3 * up - 0.45 * down,
                -0.16 * gait - 0.12 * surge + 0.2 * up - 0.38 * down,
            );
            slantBone(column);
            splash.scale.set(
                1 + 0.08 * Math.max(0, -surge) + 0.12 * down,
                1 + 0.35 * surge + 0.12 * slosh + 0.8 * down,
                1 + 0.08 * Math.max(0, -surge) + 0.12 * down,
            );
            // Its foam lies on the floor, however high it splashes.
            splash.position.y = FOAM * splash.scale.y;
            splash.rotation.y = time * 0.5;
            // The crest comes after the rest, as water does.
            crest.rotation.set(
                0.1 * Math.sin(time * 1.9 - 0.9) + 0.15 * jolt,
                0,
                0.14 * Math.sin(phase - 0.9) * gait + 0.18 * gait + 0.2 * up - 0.6 * down,
            );

            // The arm rises out of what the body loses, and comes down with all of it.
            const swing = 0.25 * Math.sin(phase + 1) * gait + 0.08 * Math.sin(time * 1.9 + 1);
            arm.rotation.set(-0.35 * up + 0.3 * down, 0, ARM.up * up + ARM.down * down + swing);
            arm.scale.setScalar(1 + 0.55 * up + 0.25 * down);
            // Curled over like a breaker while it is up, and flat once it lands.
            hand.rotation.z = -0.75 * up + 0.35 * down + 0.5 * swing;
            hand.scale.setScalar(1 + 0.3 * up + 0.25 * down);
            stump.rotation.set(0.5 * up - 0.3 * down, 0, 0.6 * swing - 0.5 * up);

            // The fish drifts a little in its window, and its tail gives a flap now and then.
            fish.position.copy(fishAt);
            fish.position.y += 0.012 * Math.sin(time * 1.4);
            const flap = ramp(Math.sin(time * 0.9), 0.55, 0.9) + gait * 0.4 + up + flash;
            fishTail.rotation.set(0, 0.45 * Math.sin(time * 14) * Math.min(1, flap), 0);

            glow.value = 0.45 + 0.08 * Math.sin(time * 1.6) + 1.1 * up;
        },
    };
};
