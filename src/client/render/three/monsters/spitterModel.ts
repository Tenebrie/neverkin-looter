import * as THREE from 'three/webgpu';
import type { SpitterModel } from '../../../../sim/models.ts';
import type { ActorView } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { ramp } from '../loftShapes.ts';
import { addShine, createBoneFigure, createPace } from './boneFigure.ts';
import type { PufferBone } from './pufferShapes.ts';
import { PUFFER_BONES, getPufferShapes } from './pufferShapes.ts';

/** The height that its shapes were made for. */
const MADE_FOR = 1.5;
/** How much longer, higher and wider it is once it has swollen: from an egg to a ball. */
const SWELL = new THREE.Vector3(0.28, 0.68, 0.62);
/** How far its spines reach, as a share of its belly: hidden in it, and all the way out. */
const SPINES = { flat: 0.86, out: 1.02 };
/** How much ground two steps cover. */
const STRIDE = 0.95;
/** How brightly its spots glow, at rest and just before it spits. */
const GLOW = { fresh: [0.06, 0.4], baked: [0.45, 1.1] } as const;

/** What moves along with its skin, as that swells. */
const ON_SKIN = [
    'mouth',
    'eyeLeft',
    'eyeRight',
    'finLeft',
    'finRight',
    'tail',
    'stove',
    'chimney',
] as const satisfies PufferBone[];

/**
 * How swollen it is: 0 at rest, 1 just before it spits, and less than 0 once it has nothing left.
 * It takes two gulps to get there, and holds the second. `spat` goes from 1 to 0 after the shot.
 */
function getSwell(pose: ActorView['pose']): { swell: number; spat: number } {
    if (pose?.name !== 'spit') return { swell: 0, spat: 0 };
    const { progress } = pose;
    if (progress < 0) {
        const part = 1 + progress;
        return { swell: 0.5 * ramp(part, 0, 0.25) + 0.5 * ramp(part, 0.35, 0.7), spat: 0 };
    }
    const out = ramp(progress, 0, 0.3);
    return { swell: 1 - 1.3 * out + 0.3 * ramp(progress, 0.55, 1), spat: 1 - progress };
}

/**
 * A pufferfish on legs. It patters about with its fins going, looks around with either eye by
 * itself, and swells up before it spits. One kind has swallowed a ship's stove.
 */
export const createSpitter: CreateShape<SpitterModel> = (model, _radius, createMaterial) => {
    const material = createMaterial(0xffffff);
    const glow = addShine(material, model.color);
    const { figure, bones } = createBoneFigure(
        PUFFER_BONES,
        getPufferShapes(model.stove === true),
        material,
    );
    const size = model.height / MADE_FOR;
    figure.scale.setScalar(size);
    const body = new THREE.Group();
    body.add(figure);

    const { hull, belly, spines, mouth, float, eyeLeft, eyeRight, tail } = bones;
    const standing = hull.position.y;
    const onSkin = ON_SKIN.map((name) => ({
        bone: bones[name],
        at: bones[name].position.clone(),
    }));
    const smokeAt = bones.puffOne.position.clone();
    const [atRest, atMost] = model.stove ? GLOW.baked : GLOW.fresh;
    const getPace = createPace(STRIDE * size);
    const seed = Math.random() * 100;
    return {
        body,
        materials: [material],
        folds: { chest: hull, share: 0.6 },
        sway(clock, step, flash, pose) {
            const { speed, phase } = getPace(body.position, step);
            const gait = Math.min(1, speed / 1.5);
            const time = clock + seed;
            const { swell, spat } = getSwell(pose);
            const full = Math.max(0, swell);
            // It trembles while it holds it in, and flutters like a balloon as it lets go.
            const tremble = Math.sin(clock * 75) * 0.02 * ramp(full, 0.7, 1);
            const flutter = Math.sin(clock * 48) * spat ** 2;
            const breath = Math.sin(time * 2.4) * 0.025 * (1 - full);
            // Now and then it hiccups.
            const hiccup = Math.max(0, Math.sin(time * 1.3) - 0.97) * 7 * (1 - full);
            const amount = swell + breath + tremble + hiccup;
            belly.scale.set(
                1 + SWELL.x * amount - flash * 0.08,
                1 + SWELL.y * amount + flutter * 0.08,
                1 + SWELL.z * amount - flutter * 0.08 + flash * 0.12,
            );
            spines.scale
                .copy(belly.scale)
                .multiplyScalar(SPINES.flat + (SPINES.out - SPINES.flat) * ramp(full, 0.1, 0.9));
            for (const { bone, at } of onSkin) bone.position.copy(at).multiply(belly.scale);

            // A ball stands higher than an egg. The shot throws it back, off its feet.
            const kick = Math.sin(Math.min(1, (1 - spat) * 2.4) * Math.PI) * Number(spat > 0);
            const bob = Math.abs(Math.sin(phase)) * 0.07 * gait;
            hull.position.y = standing + bob + full * 0.13 + hiccup * 0.1;
            hull.rotation.set(
                Math.sin(phase) * 0.16 * gait + flutter * 0.12 + flash * 0.2 * Math.sin(clock * 40),
                Math.sin(phase) * 0.1 * gait,
                0.16 * full + kick * 0.35 - 0.22 * Math.max(0, -swell) - 0.06 * gait,
            );
            figure.position.set(-kick * 0.16, kick * 0.14, 0);

            for (const [bone, side] of [
                [bones.legLeft, 1],
                [bones.legRight, -1],
            ] as const) {
                const swing = Math.sin(phase) * side;
                bone.rotation.set(side * 0.22 * full, 0, swing * 0.75 * gait + kick * 0.7);
                bone.position.y =
                    PUFFER_BONES.legLeft.at[1] +
                    Math.max(0, Math.cos(phase) * side) * 0.08 * gait +
                    // Splayed legs would reach into the ground less far, so keep the feet on it.
                    -0.01 * full;
            }

            // Its fins paddle, as if it still swam, and faster the rounder it is.
            const paddle = Math.sin(time * 5 + full * clock * 30) * (0.3 + 0.35 * full);
            bones.finLeft.rotation.set(paddle + 0.2, 0, 0);
            bones.finRight.rotation.set(-paddle - 0.2, 0, 0);
            tail.rotation.set(0, Math.sin(time * 3 + phase) * (0.35 + 0.3 * gait), 0);

            // Lips pressed together to hold it, then blown out.
            const pout = 1 - 0.3 * full + 0.75 * spat ** 2 * Number(spat > 0);
            mouth.scale.set(1 + 0.25 * full + 0.5 * spat ** 3, pout, pout);
            float.rotation.set(Math.sin(time * 2.1) * 0.25 + flutter * 0.8, 0, -0.5 * gait - kick);

            // Either eye looks around by itself, until both stare from the strain.
            const calm = 1 - full;
            const blink = full === 0 && Math.sin(time * 0.83) > 0.992 ? 0.15 : 1;
            for (const [eye, side] of [
                [eyeLeft, -1],
                [eyeRight, 1],
            ] as const) {
                const look = Math.sin(time * 0.7 + side) + Math.sin(time * 1.9 + side * 2) * 0.5;
                eye.rotation.set(0, look * 0.3 * calm, -0.25 * full);
                eye.scale.setScalar(1 + 0.3 * full - 0.12 * Math.max(0, -swell));
                eye.scale.y *= blink;
            }

            // The fire takes a breath too, and smoke comes out in puffs, thickest after the shot.
            const flicker = model.stove ? Math.sin(time * 11) * Math.sin(time * 7.3) * 0.12 : 0;
            glow.value = atRest + (atMost - atRest) * full ** 1.5 + flicker;
            if (!model.stove) return;
            for (const [index, puff] of [bones.puffOne, bones.puffTwo].entries()) {
                const rise = (time * 0.6 + index / 2) % 1;
                puff.position
                    .copy(smokeAt)
                    .setY(smokeAt.y * (1 + 0.5 * amount) - 0.05 + rise * 0.55);
                puff.position.x -= 0.08 + rise * 0.2;
                puff.rotation.y = time + index;
                puff.scale.setScalar(Math.sin(rise * Math.PI) * (0.6 + 0.5 * spat) + 0.01);
            }
            bones.chimney.rotation.z = Math.sin(clock * 30) * 0.06 * (full + spat);
        },
    };
};
