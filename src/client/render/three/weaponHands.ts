import * as THREE from 'three/webgpu';
import type { ActorView } from '../renderer.ts';
import { JOINTS } from './personShapes.ts';
import type { Grip, Hold } from './weaponMoves.ts';
import { getHold, getRest, mixHolds } from './weaponMoves.ts';

/** A weapon in a hand. */
export interface Held {
    grip: Grip;
    /** Where the left hand goes when it helps, as seen from the grip, along the weapon first. */
    second: readonly [number, number, number];
}

/** What is in either hand. What takes both hands is in the main one. */
export interface HeldWeapons {
    main?: Held | undefined;
    off?: Held | undefined;
}

/** What the weapons make the arms and the chest do. Hands without anything to do are left out. */
export interface WeaponStance {
    right?: THREE.Vector3;
    left?: THREE.Vector3;
    turn: number;
    lean: number;
    /** How much the left hand is on the weapon of the right one, from 0 to 1. */
    both: number;
    /** Whether a weapon is being used, rather than only held. */
    isMoving: boolean;
}

/** The arms that the moves are made for, and those of whoever does them. */
export interface Reach {
    /** How high the shoulders are above the hips, and how long an arm is. */
    shoulder: number;
    arm: number;
}
const PERSON: Reach = { shoulder: JOINTS.shoulder, arm: JOINTS.arm * 2 };

/** What bare hands do, as if they were a weapon. */
const FIST: Held = { grip: 'fist', second: [0, 0, 0] };

/** How quickly weapons go back to rest, per second. */
const SETTLING = 14;

/** The same with the other hand. */
const mirror = ({ hand: [x, y, z], yaw, roll, turn, ...hold }: Hold): Hold => ({
    ...hold,
    hand: [x, y, -z],
    yaw: -yaw,
    roll: -roll,
    turn: -turn,
});

/**
 * Two hands that hold weapons and use them, for any body with a chest and two arms. `place` puts the
 * weapons where the hands ended up, after the body had its say.
 */
export function createWeaponHands(chest: THREE.Object3D, reach: Reach = PERSON) {
    const createPlace = () => {
        const made = new THREE.Group();
        // First where it points, and last around itself.
        made.rotation.order = 'YZX';
        chest.add(made);
        return made;
    };
    const places = { mainHand: createPlace(), offHand: createPlace() };
    let held: HeldWeapons = {};
    let main: Hold | undefined;
    let off: Hold | undefined;
    const size = reach.arm / PERSON.arm;
    const toBody = ([x, y, z]: Hold['hand'], to: THREE.Vector3) =>
        to.set(x * size, reach.shoulder + (y - PERSON.shoulder) * size, z * size);
    const [right, left, second] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

    /** The chest turns with the move, but the weapon goes on pointing where it should. */
    const point = (place: THREE.Object3D, { yaw, pitch, roll }: Hold, turn: number) =>
        place.rotation.set(roll, yaw - turn, pitch);

    return {
        places,
        /** Takes other weapons in hand. */
        hold: (weapons: HeldWeapons): void => {
            held = weapons;
            main = off = undefined;
        },
        /** Where hands and weapons are now. `pose` may be one that weapons have no part in. */
        update(pose: ActorView['pose'], step: number): WeaponStance {
            const isBare = !held.main && !held.off;
            const use = (weapon: Held | undefined) =>
                weapon && pose && getHold(weapon.grip, pose.name, pose.progress);
            const [canMain, canOff] = isBare
                ? [use(FIST), use(FIST)]
                : [use(held.main), use(held.off)];
            // One hand at a time: the one whose turn it is, unless only the other one can do it.
            const isOff = canOff !== undefined && (canMain === undefined || pose?.isLeft === true);
            const moveMain = isOff ? undefined : canMain;
            const own = isOff ? mirror(canOff) : undefined;
            const settle = 1 - Math.exp(-step * SETTLING);
            const follow = (now: Hold | undefined, to: Hold) =>
                now ? mixHolds(now, to, settle) : to;
            // Fists are only up while they are used.
            main = moveMain ?? (held.main && follow(main, getRest(held.main.grip)));
            off = own ?? (held.off && follow(off, mirror(getRest(held.off.grip))));
            const turn = (main?.turn ?? 0) + (off?.turn ?? 0);
            if (main) point(places.mainHand, main, turn);
            if (off) point(places.offHand, off, turn);
            const both = off ? 0 : (main?.both ?? 0);
            if (off) toBody(off.hand, left);
            if (main && held.main && !off) {
                second
                    .set(...held.main.second)
                    .multiplyScalar(size)
                    .applyEuler(places.mainHand.rotation);
                left.copy(toBody(main.hand, right)).add(second);
            }
            return {
                ...(main && { right: toBody(main.hand, right) }),
                ...((off || both > 0) && { left }),
                turn,
                lean: (main?.lean ?? 0) + (off?.lean ?? 0),
                both,
                isMoving: moveMain !== undefined || own !== undefined,
            };
        },
        /** Puts the weapons in the hands, wherever those are by now. */
        place(rightHand: THREE.Vector3, leftHand: THREE.Vector3): void {
            places.mainHand.position.copy(rightHand);
            places.offHand.position.copy(leftHand);
        },
    };
}
export type WeaponHands = ReturnType<typeof createWeaponHands>;
