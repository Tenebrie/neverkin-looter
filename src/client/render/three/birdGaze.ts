import * as THREE from 'three/webgpu';
import { scatter } from './birdFeathers.ts';
import { ramp } from './loftShapes.ts';
import type { Anatomy } from './personShapes.ts';
import { createSpring } from './spring.ts';

// How birds hold their heads: still in the world, while the body under it goes on, until it has gone too far. Then the head
// catches up all at once. Standing, they look around in quick, small jerks.

/** How far the body turns before the head comes along, in radians, and how soon it does so anyway, in seconds. */
const HOLDS = { turn: 0.2, settles: 0.45 };
/** Never further than this from where it should look, in radians. */
const MOST = 0.7;
/** How far the head stays behind the body, in metres, and how soon it comes back over it, per second. */
const STILL = { most: 0.032, rate: 5 };
/** How far it goes ahead and back with every step, in metres, and for which part of one it stays still in the world. */
const NOD = { far: 0.034, inRun: 0.3, still: 0.62 };
/** How long they look at something, in seconds, and how far away that is, in radians. */
const LOOK = { least: 0.7, most: 2.8, aside: 0.62, down: 0.2, tilt: 0.2 };

const [spot, off] = [new THREE.Vector3(), new THREE.Vector3()];
const turned = new THREE.Quaternion();
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** So that no two of them look around at once. */
let born = 0;

export const createGaze: Anatomy['createGaze'] = () => {
    let seed = born++ * 17;
    const [yaw, bow, tilt, nod] = [
        createSpring(4.6, 0.92),
        createSpring(4.2, 0.9),
        createSpring(3.4, 0.8),
        createSpring(9, 1),
    ];
    /** Which way it was last asked to look in the world, how far around that is in all, and which way it is held instead. */
    let last: number | undefined;
    let [aim, held] = [0, 0];
    let since = 0;
    /** Where the head is in the world, as seen from the body. */
    const still = new THREE.Vector3();
    const look = { aside: 0, down: 0, tilt: 0, left: LOOK.most * scatter(seed) };
    const findSomething = () => {
        seed++;
        const [side, isAhead] = [scatter(seed) * 2 - 1, scatter(seed + 0.3) < 0.4];
        const far = Math.sign(side) * (0.35 + 0.65 * Math.abs(side));
        look.left = LOOK.least + (LOOK.most - LOOK.least) * scatter(seed + 0.6) ** 2;
        look.aside = isAhead ? 0 : far * LOOK.aside;
        look.down = isAhead ? 0 : (scatter(seed + 0.9) - 0.4) * LOOK.down;
        // The head cocks to one side, for a better look with one eye.
        look.tilt = scatter(seed + 0.5) < 0.35 ? -Math.sign(side) * LOOK.tilt : 0;
    };
    return (head, { step, facing, pace, stride, velocity, from, isActing, size }) => {
        if (step <= 0) return;
        const isCalm = !isActing && pace < 0.12;
        look.left -= step;
        if (!isCalm) look.left = Math.max(look.left, 0.5);
        else if (look.left <= 0) findSomething();
        // Counted on and on, so that whoever spins around never has it the wrong way round.
        const now = facing + head.rotation.y;
        aim += wrap(now - (last ?? now));
        last = now;
        const wanted = aim + (isCalm ? look.aside : 0);
        since += step;
        if (isActing || Math.abs(wanted - held) > HOLDS.turn || since > HOLDS.settles) {
            held = wanted;
            since = 0;
        }
        const seen = yaw.update(held, 0, step);
        const behind = Math.max(-MOST, Math.min(MOST, seen - aim));
        // It is taken along rather than left behind, and never catches up by more than that.
        if (behind !== seen - aim) yaw.value = aim + behind;
        head.rotation.y += behind;
        head.rotation.z -= bow.update(isCalm ? look.down : 0, 0, step);
        head.rotation.x += tilt.update(isCalm ? look.tilt : 0, 0, step);

        const { parent } = head;
        if (!parent) return;
        parent.updateWorldMatrix(true, false);
        spot.copy(head.position).applyMatrix4(parent.matrixWorld);
        spot.sub(from);
        if (still.lengthSq() === 0 || still.distanceTo(spot) > 1) still.copy(spot);
        still.lerp(spot, 1 - Math.exp(-step * STILL.rate));
        off.subVectors(still, spot);
        const far = off.length();
        if (far > 1e-6) off.multiplyScalar((STILL.most * Math.tanh(far / STILL.most)) / far);
        const speed = velocity.length();
        // It waits while the body goes on, and is thrust ahead with the next step.
        const share = (stride * 2) % 1;
        const thrust =
            share < NOD.still ? 1 - (2 * share) / NOD.still : ramp(share, NOD.still, 1) * 2 - 1;
        const walks = ramp(speed, 0.4, 1.6) * (1 - (1 - NOD.inRun) * ramp(speed, 2.5, 6));
        const ahead = nod.update(thrust * walks * NOD.far, 0, step);
        if (speed > 0.1) {
            off.x += (velocity.x / speed) * ahead;
            off.z += (velocity.y / speed) * ahead;
        }
        head.position.add(
            off.applyQuaternion(parent.getWorldQuaternion(turned).invert()).divideScalar(size),
        );
    };
};
