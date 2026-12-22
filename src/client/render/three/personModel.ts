import * as THREE from 'three/webgpu';
import type { ActorView } from '../renderer.ts';
import type { PersonLook, PersonPart } from './personShapes.ts';
import { getPersonShapes, JOINTS } from './personShapes.ts';
import { createSpring } from './spring.ts';

type Pose = ActorView['pose'];

const UP = new THREE.Vector3(0, 1, 0);
/** How far the legs swing when running, in radians, and how much ground two steps cover. */
const STRIDE = { angle: 0.8, slow: 1.3, fast: 3.1 };
/** The speed at which someone runs as fast as it looks. */
const RUNNING = 7.5;
/** Turned further than this, one walks backwards instead. */
const SIDEWAYS = 1.75;
/** Where hair grows from, on the head. */
const HAIR_ROOT = [-0.1, 0.03, 0] as const;
/** Hats are made for a larger head. */
const HAT = { at: [-0.02, 0.115, 0], turn: 0.16, size: 0.62 } as const;

/** What the hands should do now, for `PersonOptions.gesture` to change. */
export interface Gesture {
    clock: number;
    step: number;
    pose: Pose;
    /** From 0, standing, to 1, running. */
    pace: number;
    /** Where the hands go, as seen from the hips, turning with the chest. */
    left: THREE.Vector3;
    right: THREE.Vector3;
    /** How far the chest turns to the left, in radians. */
    turn: number;
}

export interface PersonOptions {
    /** Moves the hands somewhere else than to the sides. */
    gesture?: (gesture: Gesture) => void;
}

/**
 * A person with legs that follow where they walk, and hands that go where they are told. `look`
 * brings their build, hair and clothes.
 */
export function createPerson(
    look: PersonLook,
    material: THREE.Material,
    { gesture }: PersonOptions = {},
) {
    const { build } = look;
    const shapes = getPersonShapes(look);
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(build.size);
    body.add(figure);
    const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
        const made = new THREE.Group();
        made.position.set(x, y, z);
        parent.add(made);
        return made;
    };
    const add = (parent: THREE.Object3D, part: PersonPart) => {
        const mesh = new THREE.Mesh(shapes[part]?.clone(), material);
        if (shapes[part]) parent.add(mesh);
        return mesh;
    };

    const hips = group(figure, 0, JOINTS.hip);
    // The hips turn to where someone walks, and the rest of them keeps looking ahead.
    const pelvis = group(hips);
    add(pelvis, 'hips');
    const legs = [-1, 1].map((side) => {
        const thigh = group(pelvis, 0, 0, side * 0.085 * build.hips);
        const shin = group(thigh, 0, -JOINTS.leg);
        add(thigh, 'thigh');
        add(shin, 'shin');
        const skirt = group(pelvis);
        add(skirt, side < 0 ? 'skirtLeft' : 'skirtRight');
        return { side, thigh, shin, skirt, phase: side < 0 ? 0 : 0.5 };
    });
    const skirtBack = group(pelvis);
    add(skirtBack, 'skirtBack');

    const spine = group(hips);
    const midBack = group(spine, 0, JOINTS.midBack);
    /** Above the bend of the back, in the space of the hips. */
    const chest = group(midBack, 0, -JOINTS.midBack);
    add(chest, 'chest');
    const head = group(chest, 0, JOINTS.head);
    add(head, 'head');
    const hair = group(head, ...HAIR_ROOT);
    add(hair, 'hair');
    const hat = group(head, ...HAT.at);
    hat.rotation.z = HAT.turn;
    hat.scale.setScalar(HAT.size);

    const [elbow, along, reach] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const stretch = (limb: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => {
        along.subVectors(to, from);
        limb.position.lerpVectors(from, to, 0.5);
        limb.quaternion.setFromUnitVectors(UP, along.normalize());
    };
    const arms = [-1, 1].map((side) => ({
        side,
        shoulder: new THREE.Vector3(0, JOINTS.shoulder, side * 0.2 * build.shoulders),
        /** Elbows point back, out and down. */
        bend: new THREE.Vector3(-0.75, -0.35, side * 0.5).normalize(),
        upper: add(chest, 'upperArm'),
        lower: add(chest, 'lowerArm'),
        hand: new THREE.Vector3(),
    }));
    const moveArm = ({ shoulder, bend, upper, lower, hand }: (typeof arms)[number]) => {
        // No further than the arm is long.
        reach.subVectors(hand, shoulder).clampLength(0.12, JOINTS.arm * 1.98);
        hand.addVectors(shoulder, reach);
        const half = reach.length() / 2;
        const out = Math.sqrt(Math.max(0, JOINTS.arm ** 2 - half ** 2));
        // Square to the way the arm reaches, or else its parts would stretch.
        reach.normalize();
        along.copy(bend).addScaledVector(reach, -bend.dot(reach)).normalize();
        elbow.lerpVectors(shoulder, hand, 0.5).addScaledVector(along, out);
        stretch(upper, shoulder, elbow);
        stretch(lower, elbow, hand);
    };

    let last: { x: number; z: number } | undefined;
    let stride = 0;
    let pace = 0;
    let breath = 0;
    /** Where the hips point, seen from where someone looks, positive to their left. */
    let heading = 0;
    /** -1 while walking backwards. */
    let way = 1;
    const velocity = new THREE.Vector2();
    const speedUp = new THREE.Vector2();
    const springs = {
        lean: createSpring(2.4, 0.9, 0.5),
        tilt: createSpring(2.4, 0.9, 0.4),
        chestLean: createSpring(3, 0.8, 0.4),
        nod: createSpring(2.8, 0.45, 0.25),
        hair: createSpring(1.9, 0.25, 0.9),
        hairAside: createSpring(1.7, 0.25, 0.6),
        skirt: createSpring(1.8, 0.3, 0.8),
        skirtAside: createSpring(1.8, 0.3, 0.5),
    };
    const now: Gesture = {
        ...{ clock: 0, step: 0, pose: undefined, pace: 0, turn: 0 },
        ...{ left: new THREE.Vector3(), right: new THREE.Vector3() },
    };

    const sway = (clock: number, step: number, flash: number, pose: Pose) => {
        const { x, z } = body.position;
        const [dx, dz] = [x - (last?.x ?? x), z - (last?.z ?? z)];
        last = { x, z };
        if (step <= 0) return;
        const distance = Math.hypot(dx, dz);
        const speed = distance / step;
        // Further than anyone can run means that they were put somewhere else.
        const isWalking = speed > 0.5 && speed < 60;
        const facing = body.rotation.y;
        const soften = 1 - Math.exp(-step * 12);
        pace += ((isWalking ? Math.min(1, speed / RUNNING) : 0) - pace) * soften;

        // Which way they go, seen from where they look, and how they speed up.
        const previous = velocity.clone();
        if (isWalking) velocity.lerp(new THREE.Vector2(dx / step, dz / step), soften);
        else velocity.multiplyScalar(1 - soften);
        speedUp.lerp(velocity.clone().sub(previous).divideScalar(step), soften);
        const toBody = ({ x: a, y: b }: THREE.Vector2) => ({
            forward: a * Math.cos(facing) - b * Math.sin(facing),
            right: a * Math.sin(facing) + b * Math.cos(facing),
        });
        const going = toBody(velocity);
        const change = toBody(speedUp);
        if (isWalking) {
            const angle = Math.atan2(-going.right, going.forward);
            // Only well past sideways, so that they don't flip back and forth.
            if (Math.abs(angle) > SIDEWAYS) way = -1;
            else if (Math.abs(angle) < Math.PI - SIDEWAYS) way = 1;
            const turned = way > 0 ? angle : angle - Math.sign(angle) * Math.PI;
            heading += (turned - heading) * soften;
            const length = STRIDE.slow + (STRIDE.fast - STRIDE.slow) * pace;
            stride = (stride + (way * distance) / (length * build.size) + 1) % 1;
        } else heading *= 1 - soften * 0.5;
        pelvis.rotation.y = heading;

        // The legs. Bent while they swing ahead, and straight while they carry someone.
        let lowest = -Infinity;
        const rest = 1 - pace;
        const shift = (Math.sin(clock * 0.37) + Math.sin(clock * 0.23 + 1.3) * 0.6) * rest;
        for (const { side, thigh, shin, skirt, phase } of legs) {
            const angle = (stride + phase) * Math.PI * 2;
            const swing = Math.sin(angle) * STRIDE.angle * pace;
            const lifted = Math.max(0, Math.cos(angle)) * pace;
            const bend = 0.06 + 0.14 * pace + lifted * 1.45;
            thigh.rotation.z = swing + 0.04 + lifted * 0.35 + 0.06 * side * rest;
            // Feet a little apart when standing, and in line when running.
            thigh.rotation.x = -side * 0.09 * rest;
            shin.rotation.z = -bend;
            const foot =
                Math.cos(thigh.rotation.z) * JOINTS.leg +
                Math.cos(thigh.rotation.z - bend) * JOINTS.leg;
            lowest = Math.max(lowest, foot);
            // Cloth lies on a leg that comes forward, and only follows the other one a little.
            const push =
                Math.max(0, thigh.rotation.z) * 0.85 + Math.min(0, thigh.rotation.z) * 0.35;
            skirt.rotation.z = push;
            skirt.rotation.x = -side * (0.05 + 0.1 * pace);
        }
        // Whichever foot is lower carries them, with a moment in the air when running.
        const inAir = Math.abs(Math.sin(stride * Math.PI * 2)) * 0.07 * pace * pace;
        const height = lowest + (JOINTS.hip - JOINTS.leg * 2) + inAir;
        const lift = (height - hips.position.y) / step;
        hips.position.y = height;
        hips.rotation.x = shift * 0.02;

        breath += step * (1.9 + 2.2 * pace);
        const air = Math.sin(breath) * (1 + pace);

        // They lean into speeding up and turning. The hips start it, and the chest follows.
        const ahead = Math.max(-1, Math.min(1, going.forward / RUNNING));
        const lean = springs.lean.update(-0.17 * ahead - change.forward * 0.003, 0, step);
        const tilt = springs.tilt.update((going.right / RUNNING) * 0.13 + shift * 0.02, 0, step);
        const chestLean = springs.chestLean.update(lean * 0.5, 0, step);
        const nod = springs.nod.update(0, Math.max(-6, Math.min(6, lift)) * 1.2, step);
        spine.rotation.x = tilt;
        spine.rotation.z = lean + flash * 0.2;
        const twist = Math.sin(stride * Math.PI * 2) * 0.16 * pace * way;

        // Hands swing against the legs, unless they have something better to do.
        now.clock = clock;
        now.step = step;
        now.pose = pose;
        now.pace = pace;
        now.turn = heading * 0.25;
        const swing = Math.sin(stride * Math.PI * 2) * pace;
        for (const [hand, side] of [
            [now.left, -1],
            [now.right, 1],
        ] as const)
            hand.set(
                0.04 + 0.1 * pace + swing * side * 0.26,
                -0.05 + 0.2 * pace + Math.sin(clock * 1.1 + side) * 0.006,
                side * (0.29 - 0.05 * pace) * build.shoulders,
            );
        gesture?.(now);
        for (const arm of arms) {
            arm.hand.copy(arm.side < 0 ? now.left : now.right);
            arm.hand.y += air * 0.004;
            moveArm(arm);
        }
        midBack.rotation.set(tilt * 0.4, now.turn + twist, chestLean + air * 0.01);
        // The head keeps looking where they aim.
        head.rotation.y = -(now.turn + twist);
        head.rotation.z = -(lean + chestLean) * 0.7 + nod + air * 0.008;
        head.rotation.x = -tilt * 0.8;

        hair.rotation.z = springs.hair.update(
            -0.5 * Math.max(0, ahead) + 0.1,
            springs.nod.velocity * 14 - change.forward * 0.6,
            step,
        );
        hair.rotation.x = springs.hairAside.update(-tilt, change.right * 0.5, step);
        // Tails trail behind, wherever they go.
        skirtBack.rotation.z = springs.skirt.update(
            -0.75 * pace * Math.max(0.2, way) - 0.04 + Math.sin(clock * 1.2) * 0.015,
            -lift * 2,
            step,
        );
        skirtBack.rotation.x = springs.skirtAside.update(0, change.right * 0.4, step);
    };
    return { body, chest, sway, anchors: { head: hat } };
}
