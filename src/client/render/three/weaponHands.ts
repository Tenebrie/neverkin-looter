import * as THREE from 'three/webgpu';
import type { ActorView } from '../renderer.ts';
import type { Stance } from './moves/mover.ts';
import { createMover, STANCE } from './moves/mover.ts';
import type { Grip, Rest } from './moves/moveTypes.ts';
import { RESTS } from './moves/moveTypes.ts';
import { JOINTS } from './personShapes.ts';

/** A weapon in a hand. */
export interface Held {
    grip: Grip;
    /** Where the left hand goes when it helps, as seen from the grip, along the weapon first. */
    second: readonly [number, number, number];
    /** Shows how much it is being used, from 0 to 1, if that makes a difference to it. */
    open?: ((used: number) => void) | undefined;
}

/** What is in either hand. What takes both hands is in the main one. */
export interface HeldWeapons {
    main?: Held | undefined;
    off?: Held | undefined;
}

/** The arms that the moves are made for, and those of whoever does them. */
export interface Reach {
    /** How high the shoulders are above the hips, how far apart, and how long an arm is. */
    shoulder: number;
    wide: number;
    arm: number;
}
const PERSON: Reach = { shoulder: JOINTS.shoulder, wide: 0.4, arm: JOINTS.arm * 2 };
/** How far an arm can be stretched, compared with its length, and how close it keeps to the shoulder. */
export const STRETCH = { most: 0.99, least: 0.2 };

/**
 * How far ahead a hand has to be to be in front of the body rather than in it, in the proportions of a
 * person. It falls away to the sides, above the shoulders and below the hips, so a hand slides around.
 */
const getFront = (y: number, z: number) =>
    0.108 - 300 * z ** 4 - 3 * Math.max(0, y - 0.55) - 3 * Math.max(0, -y);

const AHEAD = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const ASIDE = new THREE.Vector3(0, 0, 1);

export interface WeaponHandsOptions {
    reach?: Reach;
    /** What they have in the right hand when it is empty, which their own model draws. */
    own?: Held;
    /** See `createMover`. */
    mostTurns?: number;
    /**
     * How far the whole chest is tipped back by something that a person doesn't do, in radians. The
     * weapon makes up for it, as it does for how the chest leans and turns.
     */
    getTip?: (stance: Readonly<Stance>) => number;
    /** Builds the spear that shows up in the hand of whoever throws one without having one. */
    createSpear?: () => THREE.Object3D;
}

/**
 * Two hands that hold weapons and do moves, for any body with a chest and two arms. What the rest of the
 * body should do comes along in `stance`, for the body to translate.
 */
export function createWeaponHands(
    chest: THREE.Object3D,
    { reach = PERSON, own, createSpear, getTip, mostTurns = Infinity }: WeaponHandsOptions = {},
) {
    const createPlace = () => {
        const made = new THREE.Group();
        chest.add(made);
        return made;
    };
    const places = { mainHand: createPlace(), offHand: createPlace() };
    let spear: THREE.Object3D | undefined;
    const spearPlace = createPlace();
    spearPlace.visible = false;
    const mover = createMover({ mostTurns });
    mover.hold({ main: own?.grip });
    let held: HeldWeapons = {};
    const size = reach.arm / PERSON.arm;
    const toBody = (x: number, y: number, z: number, to: THREE.Vector3) =>
        to.set(x * size, reach.shoulder + (y - PERSON.shoulder) * size, z * size);
    const [right, left, second] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const fromShoulder = new THREE.Vector3();
    const leftShoulder = new THREE.Vector3(0, reach.shoulder, -reach.wide / 2);
    const idle = { ...STANCE };
    const [turn, bend, aim, part] = [
        new THREE.Quaternion(),
        new THREE.Quaternion(),
        new THREE.Quaternion(),
        new THREE.Quaternion(),
    ];

    /** First where it points, and last around itself, as seen from the hips rather than from the chest. */
    const point = (place: THREE.Object3D, yaw: number, pitch: number, roll: number) => {
        aim.setFromAxisAngle(UP, yaw)
            .multiply(part.setFromAxisAngle(ASIDE, pitch))
            .multiply(part.setFromAxisAngle(AHEAD, roll));
        place.quaternion.copy(bend).multiply(aim);
    };

    /**
     * Where the left hand is on the weapon. It slides along it towards the right one rather than letting
     * go, where the arm isn't long enough.
     */
    const findSecond = ({ second: at }: Held) => {
        second
            .set(...at)
            .multiplyScalar(size)
            .applyQuaternion(places.mainHand.quaternion);
        const most = reach.arm * STRETCH.most * 0.985;
        const away = fromShoulder.subVectors(right, leftShoulder);
        // Where a line from the right hand along the weapon leaves the ball that the arm reaches.
        const along = second.lengthSq();
        const towards = away.dot(second);
        const inside = towards * towards - along * (away.lengthSq() - most * most);
        const far = along > 0 ? (-towards + Math.sqrt(Math.max(0, inside))) / along : 1;
        second.multiplyScalar(Math.min(1, Math.max(0.12, far))).add(right);
    };
    /** How far a hand has to move ahead to be out of the body. */
    const getPush = ({ x, y, z }: THREE.Vector3) => {
        const front = getFront(PERSON.shoulder + (y - reach.shoulder) / size, z / size);
        return Math.max(0, front * size - x);
    };
    const takeIdle = (rest: Rest | undefined, hand: THREE.Vector3, side: 'right' | 'left') => {
        const sign = side === 'right' ? 1 : -1;
        const [x, y, z] = rest?.hand ?? [
            hand.x / size,
            PERSON.shoulder + (hand.y - reach.shoulder) / size,
            (hand.z / size) * sign,
        ];
        idle[`${side}X`] = x;
        idle[`${side}Y`] = y;
        idle[`${side}Z`] = z * sign;
        const own = rest ?? RESTS.fist;
        idle[`${side}Yaw`] = own.yaw * sign;
        idle[`${side}Pitch`] = own.pitch;
        idle[`${side}Roll`] = own.roll * sign;
    };

    /** Whatever is in the hand is as large as what is left of it, and a spear is there instead of it. */
    const showThrown = (place: THREE.Object3D, gone: number) => {
        const isConjuring =
            place === places.mainHand &&
            mover.playing?.clip.throws?.what === 'pole' &&
            held.main?.grip !== 'pole' &&
            mover.progress < 0;
        if (isConjuring && !spear && createSpear) {
            spear = createSpear();
            spearPlace.add(spear);
        }
        if (place === places.mainHand) spearPlace.visible = isConjuring;
        place.visible = gone < 0.98;
        place.scale.setScalar(Math.max(0.02, 1 - gone));
    };

    return {
        places,
        mover,
        /** Where the hands should be, as of the last update. The arms may not reach all the way. */
        right,
        left,
        /** What the whole body does. */
        stance: mover.shown,
        get held(): Readonly<HeldWeapons> {
            return held;
        },
        /** Takes other weapons in hand. */
        hold: (weapons: HeldWeapons): void => {
            held = weapons;
            mover.hold({ main: (weapons.main ?? own)?.grip, off: weapons.off?.grip });
        },
        /**
         * Moves on by a frame. `idleRight` and `idleLeft` are where empty hands are without a move, and
         * `facing` where they face. `pose` may be one that hands have no part in.
         */
        update: (
            pose: ActorView['pose'],
            step: number,
            idleRight: THREE.Vector3,
            idleLeft: THREE.Vector3,
            facing = 0,
        ): void => {
            takeIdle(held.main && RESTS[held.main.grip], idleRight, 'right');
            takeIdle(held.off && RESTS[held.off.grip], idleLeft, 'left');
            if (!held.main && own) {
                const { yaw, pitch, roll } = RESTS[own.grip];
                Object.assign(idle, { rightYaw: yaw, rightPitch: pitch, rightRoll: roll });
            }
            idle.both = held.off ? 0 : held.main ? RESTS[held.main.grip].both : 0;
            const now = mover.update(pose, step, idle, facing);
            // The chest leans and turns with the move, but the weapon goes on pointing where it should.
            bend.setFromAxisAngle(ASIDE, now.lean - (getTip?.(now) ?? 0)).multiply(
                turn.setFromAxisAngle(UP, -now.turn),
            );
            point(places.mainHand, now.rightYaw, now.rightPitch, now.rightRoll);
            point(places.offHand, now.leftYaw, now.leftPitch, now.leftRoll);
            toBody(now.rightX, now.rightY, now.rightZ, right);
            toBody(now.leftX, now.leftY, now.leftZ, left);
            const holder = held.main ?? own;
            if (holder && now.both > 0.001) {
                findSecond(holder);
                left.lerp(second, Math.min(1, now.both));
            }
            // What both hands hold moves out of the body with both of them.
            const [pushRight, pushLeft] = [getPush(right), getPush(left)];
            const shared = Math.max(pushRight, pushLeft) * Math.min(1, now.both);
            right.x += Math.max(pushRight, shared);
            left.x += Math.max(pushLeft, shared);
            showThrown(places.mainHand, now.rightGone);
            showThrown(places.offHand, now.leftGone);
        },
        /** Puts the weapons in the hands, wherever those are by now. */
        place(rightHand: THREE.Vector3, leftHand: THREE.Vector3): void {
            places.mainHand.position.copy(rightHand);
            places.offHand.position.copy(leftHand);
            spearPlace.position.copy(rightHand);
            spearPlace.quaternion.copy(places.mainHand.quaternion);
            const { used } = mover.shown;
            held.main?.open?.(used);
            held.off?.open?.(used);
        },
    };
}
export type WeaponHands = ReturnType<typeof createWeaponHands>;
