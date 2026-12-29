import * as THREE from 'three/webgpu';
import { ramp } from './loftShapes.ts';

/** An arm of two parts, each of them drawn along its y axis, from the shoulder to the hand. */
export interface Arm {
    shoulder: THREE.Vector3;
    upper: THREE.Object3D;
    lower: THREE.Object3D;
}

/** An arm that reaches ahead, on the right, and where its elbow points then: down and out. */
const AHEAD = new THREE.Vector3(0.97, -0.23, 0).normalize();
const ELBOW = new THREE.Vector3(-0.15, -0.62, 0.77).normalize();
/** And once it hangs, when it is swung back from there: hardly out at all, or they would look like a robot. */
const HANGING = new THREE.Vector3(-0.15, -0.95, 0.28).normalize();
/** And with the hand behind the back: straight out to the side, away from whatever is behind them. */
const AKIMBO = new THREE.Vector3(0.3, -0.12, 0.95).normalize();
/** How far out an elbow is at least, for what drags it, in metres: an arm that is nearly straight would spin around. */
const LEAST_BEND = 0.12;
const swing = new THREE.Quaternion();

/**
 * Which way the elbow of an arm points that reaches towards `reach`, as seen from the chest: what it does
 * ahead, swung along with the arm. That puts it behind an arm that hangs, ahead of the chest for one that
 * reaches across it, and to the side of one that is raised. Every way to choose an elbow has somewhere
 * that it flips around. Here that is straight back through the shoulder, where no arm goes.
 */
export function aimElbow(out: THREE.Vector3, reach: THREE.Vector3, side: number): THREE.Vector3 {
    // Worked out for the right arm, and mirrored for the left one.
    out.set(reach.x, reach.y, reach.z * side).normalize();
    // Not behind the back, where the elbow has to go around the body.
    const hanging = ramp(-out.y, 0.6, 0.97) * ramp(out.x, -0.4, 0);
    // Behind them, towards the middle and down, unlike an arm that is swung back over a shoulder.
    const isTucked = ramp(-out.x, 0.12, 0.42) * ramp(-out.z, -0.05, 0.12) * ramp(-out.y, 0.1, 0.45);
    swing.setFromUnitVectors(AHEAD, out);
    out.lerpVectors(ELBOW, HANGING, hanging).normalize().applyQuaternion(swing);
    out.lerp(AKIMBO, isTucked).normalize();
    out.z *= side;
    return out;
}

/**
 * Moves arms so that they end in a hand, or as far that way as they reach, where the hand is then put.
 * `length` is that of either part, and `least` and `most` how much of both together they stretch.
 *
 * `dragged` is how far the elbow of one that hangs loosely is away from where it would be, in metres.
 *
 * Both parts are turned by the plane that the elbow bends in. Only pointing them the right way would leave
 * open how far they are twisted, and they would flip around as they hang straight down.
 */
export function createArmMover({
    length,
    least,
    most,
}: {
    length: number;
    least: number;
    most: number;
}) {
    const [reach, elbow, pole] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const [ahead, along, hinge] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const turn = new THREE.Matrix4();
    const place = (part: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) => {
        along.subVectors(to, from).normalize();
        ahead.crossVectors(along, hinge);
        part.position.lerpVectors(from, to, 0.5);
        part.quaternion.setFromRotationMatrix(turn.makeBasis(ahead, along, hinge));
    };
    return (
        { shoulder, upper, lower }: Arm,
        hand: THREE.Vector3,
        dragged?: Readonly<THREE.Vector3>,
    ): void => {
        reach.subVectors(hand, shoulder).clampLength(length * 2 * least, length * 2 * most);
        hand.addVectors(shoulder, reach);
        const half = reach.length() / 2;
        const out = Math.sqrt(Math.max(0, length ** 2 - half ** 2));
        reach.normalize();
        // Square to the way the arm reaches, or else its parts would stretch.
        aimElbow(pole, reach, Math.sign(shoulder.z));
        if (dragged) pole.addScaledVector(dragged, 1 / Math.max(LEAST_BEND, out));
        pole.addScaledVector(reach, -pole.dot(reach)).normalize();
        hinge.crossVectors(reach, pole);
        elbow.lerpVectors(shoulder, hand, 0.5).addScaledVector(pole, out);
        place(upper, shoulder, elbow);
        place(lower, elbow, hand);
    };
}
