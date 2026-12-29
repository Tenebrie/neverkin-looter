import * as THREE from 'three/webgpu';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { createStepping } from './steppingFeet.ts';
import { addSkins, clamp, createBones, createPaintedMaterial, mix, smooth } from './dockRig.ts';
import { STRAY_BONES, STRAY_HEIGHT, STRAY_LEG, STRAY_LEGS, getStrayShapes } from './strayShapes.ts';

/** How high its basket is while it stands, lies down, and rolls. */
const HEIGHT = { standing: 0.68, lying: 0.33, rolling: 0.37 };
/** Left alone for this many seconds, it lies down. */
const TIME_TO_LIE = 3.5;
/** The part of its recovery for which it rolls, before it tips over whatever is in it. */
const ROLLS_FOR = 0.6;
/** How far around it lies when it has fallen over, in radians, and how high that lifts it. */
const FALLEN = { turn: 2.15, height: 1.05 };

/** How far it draws back for a shove, and how far it has thrust, each from 0 to 1. */
function getShove(pose: ActorView['pose']): { back: number; thrust: number } {
    if (pose?.name !== 'shove') return { back: 0, thrust: 0 };
    const { progress } = pose;
    if (progress < 0) return { back: smooth(clamp((1 + progress) / 0.7)), thrust: 0 };
    const out = clamp(progress / 0.1);
    return { back: 1 - out, thrust: out * (1 - smooth(clamp((progress - 0.15) / 0.45))) };
}

/** It trots. */
const PACE = { stride: 1.05, carries: 0.44, lift: 0.14 };
/** How far its wheels are ahead of its hips in front, and behind them at the back. */
const SPREAD = 0.04;

/** How far its legs are folded, how much it shakes, and how far it tips forwards, each from 0 to 1. */
function getRoll(pose: ActorView['pose']): { folded: number; shake: number; tipped: number } {
    if (pose?.name !== 'freewheel') return { folded: 0, shake: 0, tipped: 0 };
    const { progress } = pose;
    if (progress < 0) {
        const part = 1 + progress;
        return { folded: smooth(clamp(part / 0.35)), shake: part, tipped: 0 };
    }
    const since = clamp((progress - ROLLS_FOR) / (1 - ROLLS_FOR));
    const tipped = smooth(clamp(since / 0.25)) * (1 - smooth(clamp((since - 0.45) / 0.55)));
    return {
        folded: 1 - smooth(clamp((since - 0.5) / 0.5)),
        shake: progress < ROLLS_FOR ? 1 : 0,
        tipped,
    };
}

/**
 * Bends a leg so that its wheel is at `spot`, as seen from its hip in a basket that is turned like `held`. `bend` is which
 * way its knee points.
 */
function bendLeg(
    { hip, knee, wheel }: Readonly<Record<'hip' | 'knee' | 'wheel', THREE.Bone>>,
    { x, y, z }: Readonly<THREE.Vector3>,
    bend: 1 | -1,
    held: THREE.Quaternion,
): void {
    const { thigh, shin } = STRAY_LEG;
    const below = Math.hypot(y, z);
    const reach = Math.min(thigh + shin - 0.002, Math.max(0.08, Math.hypot(x, below)));
    const atHip = Math.acos((thigh ** 2 + reach ** 2 - shin ** 2) / (2 * thigh * reach));
    const atKnee = Math.acos((thigh ** 2 + shin ** 2 - reach ** 2) / (2 * thigh * shin));
    hip.rotation.x = Math.atan2(-z, -y);
    hip.rotation.z = Math.atan2(x, below) + bend * atHip;
    knee.rotation.z = -bend * (Math.PI - atKnee);
    // The fork stays upright, whatever the leg and the basket do.
    wheel.quaternion.copy(held).multiply(hip.quaternion).multiply(knee.quaternion).invert();
}

/**
 * A shopping trolley that nobody brought back, and that behaves like a dog that nobody took home. It trots, sniffs
 * the ground, lies down when nothing happens, and folds its legs onto its wheels to roll.
 */
export const createStray: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    // Turns it over when it falls, around where it stands.
    const roller = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / STRAY_HEIGHT);
    roller.add(figure);
    body.add(roller);
    const material = createPaintedMaterial(createMaterial);
    const bones = createBones(figure, STRAY_BONES);
    const shapes = getStrayShapes(model.color);
    addSkins(figure, bones, material, [
        { shape: shapes.body, castsShadow: true },
        { shape: shapes.small, castsShadow: false },
    ]);

    const { basket, growth, flap } = bones;
    const legs = STRAY_LEGS.map((name) => {
        const isFront = name.startsWith('front');
        const isLeft = name.endsWith('Left');
        return {
            joints: { hip: bones[name], knee: bones[`${name}Knee`], wheel: bones[`${name}Wheel`] },
            isFront,
            // Diagonal pairs go together.
            offset: isFront === isLeft ? 0 : 0.5,
            at: STRAY_BONES[name].at,
        };
    });
    const [spot, upright] = [new THREE.Vector3(), new THREE.Quaternion()];
    const seed = Math.random() * 100;
    const { feet, update: stepOn } = createStepping(
        body,
        legs.map(({ at, offset, isFront }) => ({
            ...{ x: at[0] + (isFront ? SPREAD : -SPREAD), z: at[2], offset },
        })),
        PACE,
    );
    let lying = 0;
    /** How far it has fallen over, from 0 to 1. */
    let fallen = 0;
    let bounce = 0;
    return {
        body,
        materials: [material],
        folds: { chest: bones.basket, share: 0.6 },
        sway(clock, step, flash, pose, _health, _dress, state) {
            const { phase, gait, still } = stepOn(step, figure.scale.x);
            const { back, thrust } = getShove(pose);
            const { folded, shake, tipped } = getRoll(pose);
            const isFallen = state === 'toppled';
            const busy = Math.max(back, thrust, folded, flash, Number(isFallen));

            const wasFallen = fallen;
            // Down faster than up again.
            fallen = clamp(fallen + (isFallen ? step / 0.22 : -step / 0.35));
            if (wasFallen < 1 && fallen === 1) bounce = 1;
            bounce *= Math.exp(-step * 9);
            const wantsToLie = still > TIME_TO_LIE && busy < 0.05;
            lying += (Number(wantsToLie) - lying) * (1 - Math.exp(-step * (wantsToLie ? 3 : 12)));

            // Its nose goes to the ground in bouts, and quivers there.
            const curious = clamp(Math.sin(clock * 0.8 + seed) * 3 - 1) * clamp(still / 0.4);
            const sniff = curious * (1 - lying) * (1 - busy);
            const wag = Math.sin(clock * 11 + seed) * (0.05 * sniff + 0.03 * gait * (1 - folded));
            const breath = Math.sin(clock * 1.6 + seed);
            const rattle = Math.sin(clock * 61) * shake;

            const trot = Math.abs(Math.sin(phase)) * 0.055 * gait * (1 - folded);
            const low = mix(HEIGHT.standing, HEIGHT.lying, lying);
            const height = mix(low, HEIGHT.rolling, folded) + trot + breath * 0.008 + 0.3 * tipped;
            basket.position.set(
                -0.2 * back + 0.3 * thrust - 0.1 * shake * (1 - clamp(gait)) * folded,
                height + rattle * 0.012 - 0.05 * sniff,
                0,
            );
            const lean =
                -0.26 * sniff +
                Math.sin(sniff * clock * 26) * 0.025 * sniff +
                Math.sin(phase * 2) * 0.035 * gait * (1 - folded) -
                0.16 * back +
                0.2 * thrust -
                1.15 * tipped +
                0.05 * lying +
                flash * 0.12;
            basket.rotation.set(
                Math.cos(phase) * 0.05 * gait * (1 - folded) + rattle * 0.02,
                wag,
                lean,
            );
            growth.rotation.set(
                Math.sin(clock * 1.9 + seed) * 0.06 - basket.rotation.x * 1.5,
                0,
                Math.sin(clock * 1.4 + seed) * 0.05 + 0.2 * gait - lean * 0.4 - 0.2 * thrust,
            );
            flap.rotation.z =
                0.25 + Math.abs(Math.sin(phase + 0.6)) * 0.3 * gait + rattle * 0.12 + tipped;

            const kick = fallen * (0.5 + 0.5 * Math.sin(clock * 2.3 + seed));
            const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
            upright.copy(basket.quaternion).invert();
            for (const [index, { joints, isFront, offset, at }] of legs.entries()) {
                const foot = feet[index]!;
                // It stands on them as long as it doesn't roll on them.
                const stands = (1 - folded) * (1 - fallen);
                const spread = (isFront ? 1 : -1) * (SPREAD + 0.08 * folded + 0.12 * lying);
                const rest = (isFront ? 1 : -1) * SPREAD;
                const swing = (foot.x - at[0] - rest) * stands;
                const lift = foot.lift * stands;
                // Where its wheel should be, and where that is from its hip as the basket leans now.
                const hipX = at[0] * cos - at[1] * sin;
                const hipY = at[0] * sin + at[1] * cos;
                let ahead = at[0] + spread + swing - (basket.position.x + hipX);
                let below = basket.position.y + hipY - STRAY_LEG.wheel - lift;
                // In the air it has nothing to stand on, so its legs paddle.
                const paddle = clock * 9 + offset * Math.PI * 2 + seed;
                ahead = mix(ahead, Math.cos(paddle) * 0.2 * kick + spread, fallen);
                below = mix(below, 0.5 + Math.sin(paddle) * 0.1 * kick, fallen);
                // Tipped over, the hind ones leave the ground with the basket.
                if (!isFront) below = mix(below, 0.4, tipped);
                spot.set(hipX + ahead, hipY - below, at[2] + (foot.z - at[2]) * stands);
                spot.applyQuaternion(upright);
                spot.x -= at[0];
                spot.y -= at[1];
                spot.z -= at[2];
                bendLeg(joints, spot, isFront ? 1 : -1, basket.quaternion);
            }

            const over = smooth(fallen);
            roller.rotation.x = over * FALLEN.turn + Math.sin(clock * 30) * bounce * 0.12;
            roller.position.y =
                (over * FALLEN.height + Math.sin(fallen * Math.PI) * 0.35) * figure.scale.x +
                bounce * 0.08;
        },
    };
};
