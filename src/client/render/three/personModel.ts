import * as THREE from 'three/webgpu';
import type { ActorView } from '../renderer.ts';
import type { Cloth } from './cloth.ts';
import { createCloth } from './cloth.ts';
import { getBodyTurn } from './tippedBodies.ts';
import type { Garment, PersonLook, PersonPart } from './personShapes.ts';
import { dressPerson, JOINTS } from './personShapes.ts';
import { createSpring } from './spring.ts';
import type { WeaponStance } from './weaponHands.ts';
import { createWeaponHands } from './weaponHands.ts';

type Pose = ActorView['pose'];

const UP = new THREE.Vector3(0, 1, 0);
/** How far the legs swing when running, in radians, and how much ground two steps cover. */
const STRIDE = { angle: 0.8, slow: 1.3, fast: 3.1 };
/** The speed at which someone runs as fast as it looks. */
const RUNNING = 7.5;
/** Turned further than this, one walks backwards instead. */
const SIDEWAYS = 1.75;
/** Where hair grows from, on the head. */
export const HAIR_ROOT = [-0.1, 0.03, 0] as const;
/** Hats are made for a larger head. */
const HAT = { at: [-0.02, 0.115, 0], turn: 0.08, size: 0.6 } as const;

/** What the hands should do now, for `PersonOptions.gesture` to change. */
export interface Gesture {
    clock: number;
    step: number;
    pose: Pose;
    /** Which way a dodge goes, seen from where they face. 0 is ahead. */
    way: number;
    /** From 0, standing, to 1, running. */
    pace: number;
    /** Where the hands go, as seen from the hips, turning with the chest. */
    left: THREE.Vector3;
    right: THREE.Vector3;
    /** How far the chest turns to the left, in radians. */
    turn: number;
    /** The same for where they look, seen from where they face. */
    look: number;
    /** How far the head is bent down, in radians. */
    bow: number;
    /** How far they lean ahead, in radians. */
    lean: number;
    /** What the weapons in their hands have them do, which `left`, `right` and `turn` already follow. */
    weapons: WeaponStance;
}

export interface PersonOptions {
    /** Moves the hands somewhere else than to the sides. */
    gesture?: (gesture: Gesture) => void;
}

/**
 * A person with legs that follow where they walk, and hands that go where they are told. `look`
 * brings their build, hair and own clothes, and `wear` dresses them in others.
 */
export function createPerson(
    look: PersonLook,
    material: THREE.Material,
    { gesture }: PersonOptions = {},
) {
    const { build } = look;
    /** For what shines by itself, such as an ember. */
    const bright = new THREE.MeshBasicNodeMaterial({ vertexColors: true });
    const EMPTY = new THREE.BufferGeometry();
    EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    const meshes: { part: PersonPart; mesh: THREE.Mesh; shine: THREE.Mesh }[] = [];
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
        const mesh = new THREE.Mesh(EMPTY, material);
        const shine = new THREE.Mesh(EMPTY, bright);
        shine.userData['castsShadow'] = false;
        mesh.add(shine);
        parent.add(mesh);
        meshes.push({ part, mesh, shine });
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
        return { side, thigh, shin, phase: side < 0 ? 0 : 0.5 };
    });
    let cloths: readonly Cloth[] = [];
    /** Along both legs, as seen from the pelvis, for cloth to lie on. */
    const alongLegs = Array.from({ length: 14 }, () => new THREE.Vector3());

    const wear = (garments: readonly Garment[]) => {
        const { parts, shine, cloth } = dressPerson(look, garments);
        for (const { part, mesh, shine: shining } of meshes) {
            for (const [one, shape] of [
                [mesh, parts[part]],
                [shining, shine[part]],
            ] as const) {
                if (one.geometry !== EMPTY) one.geometry.dispose();
                // Both arms and both legs are alike, and each lets go of its own.
                one.geometry = shape?.clone() ?? EMPTY;
                one.visible = shape !== undefined || one === mesh;
            }
        }
        for (const { mesh } of cloths) {
            mesh.removeFromParent();
            mesh.geometry.dispose();
        }
        cloths = cloth.map((spec) => createCloth(spec, material));
        for (const { mesh } of cloths) pelvis.add(mesh);
    };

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

    const weapons = createWeaponHands(chest);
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
    };
    const now: Gesture = {
        ...{
            clock: 0,
            step: 0,
            pose: undefined,
            way: 0,
            pace: 0,
            turn: 0,
            look: 0,
            bow: 0,
            lean: 0,
        },
        weapons: { turn: 0, lean: 0, both: 0, isMoving: false },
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
        const facing = getBodyTurn(body);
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
        for (const { side, thigh, shin, phase } of legs) {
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
        now.way = pose?.heading === undefined ? 0 : pose.heading + facing;
        now.pace = pace;
        now.turn = heading * 0.25;
        now.look = now.bow = now.lean = 0;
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
        const stance = (now.weapons = weapons.update(pose, step));
        if (stance.right) now.right.copy(stance.right);
        // The second hand lets go of a weapon little by little.
        if (stance.left) now.left.lerp(stance.left, stance.both || 1);
        now.turn += stance.turn;
        now.lean += stance.lean;
        gesture?.(now);
        for (const arm of arms) {
            arm.hand.copy(arm.side < 0 ? now.left : now.right);
            arm.hand.y += air * 0.004;
            moveArm(arm);
        }
        // Arms end where they can reach.
        weapons.place(arms[1]?.hand ?? now.right, arms[0]?.hand ?? now.left);
        midBack.rotation.set(tilt * 0.4, now.turn + twist, chestLean + air * 0.01 - now.lean);
        // The head keeps looking where they aim.
        head.rotation.y = now.look - (now.turn + twist);
        head.rotation.z = -now.bow - (lean + chestLean) * 0.7 + nod + air * 0.008;
        head.rotation.x = -tilt * 0.8;

        hair.rotation.z = springs.hair.update(
            -0.36 * Math.max(0, ahead) + 0.08,
            springs.nod.velocity * 14 - change.forward * 0.6,
            step,
        );
        hair.rotation.x = springs.hairAside.update(-tilt, change.right * 0.5, step);

        // Seven points on each leg: four down to the knee, and three below it.
        legs.forEach(({ thigh, shin }, leg) => {
            thigh.updateMatrix();
            shin.updateMatrix();
            for (let index = 0; index < 7; index++) {
                const at = alongLegs[leg * 7 + index];
                if (!at) continue;
                const isLower = index > 3;
                const down = isLower ? (index - 3) / 3 : (index + 0.5) / 4;
                at.set(0, -JOINTS.leg * down, 0);
                if (isLower) at.applyMatrix4(shin.matrix);
                at.applyMatrix4(thigh.matrix);
            }
        });
        for (const cloth of cloths) cloth.update(clock, step, alongLegs);
    };
    // Once every part is there.
    wear([]);
    const anchors = { head: hat, ...weapons.places };
    return { body, chest, sway, wear, hold: weapons.hold, anchors };
}
