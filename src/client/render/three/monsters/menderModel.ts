import * as THREE from 'three/webgpu';
import type { PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { ramp } from '../loftShapes.ts';
import { createSpring } from '../spring.ts';
import { aimBone, bendLeg, createBoneSkin, createPaintedMaterial } from './boneSkin.ts';
import { MENDER_FRAME as FRAME, createMenderShapes } from './menderShapes.ts';

/** How far to a side it pulls its bell, in radians, and how hard it lets go of it. */
const PULL = 1.05;
const SWING = 13;
/** How long the gull is up in the air after a ring. */
const FLIGHT_SECONDS = 1.1;

/**
 * A crab in a bell buoy, too shy to look at anyone from the front: it scuttles sideways. It pulls the
 * rope of its bell to help its friends, which wakes the gull on top every time.
 */
export const createMender: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / FRAME.height);
    body.add(figure);
    const { material, beat } = createPaintedMaterial(createMaterial);
    const { joint, fasten, draw } = createBoneSkin(figure, material);
    const shapes = createMenderShapes(model.color);

    const buoy = joint();
    const bell = joint(FRAME.pivot, buoy);
    const gull = joint(FRAME.perch, buoy);
    const wings = [1, -1].map((side) => joint([0, 0.2, side * 0.07], gull));
    const eyes = [1, -1].map((side) =>
        joint([FRAME.eye[0], FRAME.eye[1], side * FRAME.eye[2]], buoy),
    );
    const legs = FRAME.legs.map((degrees, index) => {
        const angle = (degrees * Math.PI) / 180;
        const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
        const [thigh, shin] = [joint(), joint()];
        // Those that stand next to each other step in turn.
        const phase = (Math.floor(index / 2) + index) % 2 === 0 ? 0 : Math.PI;
        return { out, thigh, shin, phase, pole: out.clone().setY(1.3), index };
    });
    const claws = [1, -1].map((side) => ({ side, upper: joint(), lower: joint() }));
    const rope = joint();
    draw(
        [
            {
                castsShadow: true,
                parts: [
                    fasten(shapes.buoy, buoy),
                    fasten(shapes.bell, bell),
                    ...legs.flatMap(({ thigh, shin, index }) => [
                        fasten(shapes.upperLeg(), thigh),
                        fasten(shapes.lowerLeg(index === 0), shin),
                    ]),
                ],
            },
            {
                castsShadow: false,
                parts: [
                    ...eyes.map((eye) => fasten(shapes.eye.clone(), eye)),
                    // One claw is for the rope, and the other far too large for it.
                    ...claws.flatMap(({ upper, lower, side }) => [
                        fasten(shapes.upperClaw(), upper),
                        fasten(shapes.lowerClaw(side > 0 ? 0.85 : 1.35), lower),
                    ]),
                    fasten(shapes.rope, rope),
                    fasten(shapes.gull, gull),
                    ...wings.map((wing, index) => fasten(shapes.wing(index === 0 ? 1 : -1), wing)),
                ],
            },
        ],
        new THREE.Box3(new THREE.Vector3(-0.6, 0, -0.65), new THREE.Vector3(0.7, 2.3, 0.65)),
        2.5,
    );

    const swing = createSpring(1.9, 0.09, 1.3);
    const height = createSpring(2.6, 0.25, 0.4);
    const seed = Math.random() * 20;
    const [hip, foot, pole, tie] = [
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
    ];
    const up = new THREE.Vector3(0, 1, 0);
    /** Which way it goes, as its legs see it. */
    const way = new THREE.Vector3();
    let last: { x: number; z: number } | undefined;
    let walking = 0;
    let stride = 0;
    let yaw = 0;
    let pulled = 0;
    let isPulling = false;
    /** Long enough ago for the last one to have died away. */
    let sinceRing = 60;
    return {
        body,
        materials: [material],
        folds: { chest: bell, share: 0.7 },
        sway(clock, step, flash, pose) {
            const { x, z } = body.position;
            const [dx, dz] = [x - (last?.x ?? x), z - (last?.z ?? z)];
            last = { x, z };
            if (step <= 0) return;
            const speed = Math.hypot(dx, dz) / step;
            // Further than anyone can run means that it was put somewhere else.
            const moving = speed > 0.3 && speed < 40 ? speed : 0;
            walking += (Math.min(1, moving / 2) - walking) * (1 - Math.exp(-step * 9));
            stride += moving * step * 5.2;
            const time = clock + seed;

            // Sideways, whichever side leaves it looking more to the front.
            const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
            const heading = wrap(Math.atan2(dz, dx) + body.rotation.y);
            const sideways = Math.abs(heading) < 0.01 ? Math.PI / 2 : heading;
            const goal = moving > 0 ? wrap(sideways - (Math.sign(sideways) * Math.PI) / 2) : 0;
            yaw += wrap(goal - yaw) * (1 - Math.exp(-step * 8));
            figure.rotation.y = -yaw;
            if (moving > 0) way.set(Math.cos(heading - yaw), 0, Math.sin(heading - yaw));

            // Down with the rope, and then it lets go: the bell swings on long after.
            const progress = pose?.name === 'spit' ? pose.progress : undefined;
            const isWinding = progress !== undefined && progress < 0;
            if (isWinding) {
                pulled = ramp(progress, -1, -0.35);
                swing.value = -PULL * pulled;
                swing.velocity = 0;
            } else {
                if (isPulling) {
                    swing.velocity = SWING;
                    sinceRing = 0;
                }
                pulled *= Math.exp(-step * 14);
                const push = Math.sin(stride) * walking * 22 + Math.sin(clock * 31) * flash * 160;
                swing.update(0, push, step);
            }
            isPulling = isWinding;
            sinceRing += step;
            bell.rotation.x = swing.value;
            const ringing = Math.exp(-sinceRing * 1.8);
            const toll = Math.abs(Math.sin(sinceRing * Math.PI * 1.9)) ** 2;
            beat.value = 0.25 + 0.1 * Math.sin(time * 2) + 0.5 * pulled + ringing * (0.6 + toll);

            // It crouches under the rope, and jumps up with the first stroke.
            const jolt = Math.sin(clock * 42) * flash;
            const rise = height.update(
                -0.2 * pulled - flash * 0.16,
                sinceRing < 0.08 ? 60 : 0,
                step,
            );
            const breath = Math.sin(time * 1.8) * 0.02;
            const bob = Math.abs(Math.sin(stride)) * 0.05 * walking;
            buoy.position.set(0, rise + breath + bob, 0);
            buoy.rotation.set(
                -swing.value * 0.14 + Math.sin(stride) * 0.07 * walking + jolt * 0.1,
                Math.sin(time * 0.7) * 0.05,
                Math.sin(time * 1.1) * 0.03,
            );

            for (const { out, thigh, shin, phase, pole: knee } of legs) {
                hip.copy(out).multiplyScalar(FRAME.hip.out);
                hip.y = FRAME.hip.y + buoy.position.y;
                const at = stride + phase;
                foot.copy(out).multiplyScalar(FRAME.foot);
                foot.addScaledVector(way, Math.sin(at) * 0.17 * walking);
                foot.y = Math.max(0, Math.cos(at)) * 0.17 * walking;
                bendLeg([thigh, shin], [FRAME.thigh, FRAME.shin], hip, foot, knee);
            }

            // Its eyes look around, one after the other, and go into hiding when it is hit.
            eyes.forEach((eye, index) => {
                const look = Math.sin(time * (0.8 + index * 0.27) + index * 2);
                const hidden = Math.min(1, flash * 1.5);
                eye.rotation.set(
                    (index === 0 ? 0.2 : -0.2) + look * 0.12,
                    look * 0.3,
                    -hidden * 0.9,
                );
                eye.scale.setScalar(1 + 0.2 * pulled - hidden * 0.35);
            });

            // One claw is always on the rope.
            buoy.updateMatrix();
            bell.updateMatrix();
            tie.set(...FRAME.tie)
                .applyMatrix4(bell.matrix)
                .applyMatrix4(buoy.matrix);
            for (const { side, upper, lower } of claws) {
                const [sx, sy, sz] = FRAME.claw.shoulder;
                hip.set(sx, sy, sz * side).applyMatrix4(buoy.matrix);
                if (side > 0) {
                    const tug = Math.sin(time * 2.1) * 0.03;
                    foot.set(0.52 - 0.1 * pulled, 0.98 + tug - 0.62 * pulled, 0.56 + 0.22 * pulled);
                } else {
                    const wave =
                        Math.sin(time * 1.6) * 0.05 + ringing * Math.sin(clock * 19) * 0.12;
                    foot.set(0.72, 0.92 + wave + 0.3 * ringing, -0.52);
                }
                foot.y += rise * 0.6;
                pole.set(0.6, -0.3, side);
                const { upper: long, lower: short } = FRAME.claw;
                bendLeg([upper, lower], [long, short], hip, foot, pole);
                if (side > 0) {
                    rope.position.copy(foot);
                    tie.sub(foot);
                    rope.scale.set(tie.length(), 1, 1);
                    aimBone(rope, tie, up);
                }
            }

            // The gull was asleep.
            const flight = Math.min(1, sinceRing / FLIGHT_SECONDS);
            const isUp = flight < 1;
            const air = Math.sin(flight * Math.PI);
            gull.position.y = FRAME.perch[1] + air * 0.55;
            gull.rotation.set(
                0,
                Math.round(Math.sin(time * 0.35) * 2) * 0.8 + (isUp ? flight * Math.PI * 2 : 0),
                0.25 * air,
            );
            wings.forEach((wing, index) => {
                const side = index === 0 ? 1 : -1;
                const flap = isUp ? Math.sin(clock * 34) * 0.8 - 0.2 : 0.9;
                wing.rotation.x = side * flap;
                wing.scale.z = isUp ? 1.25 : 0.55;
            });
        },
    };
};
