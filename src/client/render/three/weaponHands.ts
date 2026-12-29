import * as THREE from 'three/webgpu';
import type { ActorView } from '../renderer.ts';
import type { LegCount } from './moves/allMoves.ts';
import { LONG } from './moves/allMoves.ts';
import type { FreeHand } from './freeHand.ts';
import { createFreeHand } from './freeHand.ts';
import type { Stance } from './moves/mover.ts';
import { createMover, ease, getDrumBeat, STANCE } from './moves/mover.ts';
import type { Grip, Rest } from './moves/moveTypes.ts';
import { RESTS } from './moves/moveTypes.ts';
import { ramp } from './loftShapes.ts';
import { JOINTS } from './personShapes.ts';

/** A weapon in a hand. */
export interface Held {
    grip: Grip;
    /** Where the left hand goes when it helps, as seen from the grip, along the weapon first. */
    second: readonly [number, number, number];
    /** How far it reaches out behind the hand. */
    behind: number;
    /** What the other hand does meanwhile, if it is empty. At the side, if nothing says so. */
    freeHand?: FreeHand;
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

/** How much room a long weapon needs around the middle of the body, from the hips up to the shoulders. */
const TORSO = { room: 0.23, low: -0.1, high: 0.5, soft: 0.12 };
/** How quickly a weapon that was stuck is taken along again, per second, and how far hands go with it. */
const LET_GO = { rate: 12, reach: 0.5 };

/** Where a skirt begins, as seen from the hips, how long it is, and how much room to leave around it. */
const SKIRT = { top: 0.13, length: 0.86, room: 0.09 };
/**
 * How far from the middle something has to be at a height to hang outside of the widest skirt, in the
 * proportions of a person. A skirt that flies out is wider, and doesn't reach as far down. Legs
 * have `pushed` it out by that much more.
 */
const getSkirt = (y: number, flare: number, pushed: number) => {
    const down = (SKIRT.top - y) / (SKIRT.length * (1 - 0.4 * flare));
    const wide = (0.46 + 0.4 * flare) * Math.min(1, Math.max(0, down)) ** (1.25 - 0.45 * flare);
    // From nothing where it begins, so that nothing jumps as it gets there.
    return (0.21 + wide + pushed + SKIRT.room) * ramp(down, 0, 0.2);
};

/** How quickly a skirt that flew out falls back, per second. */
const FALLING = 3;
/** How far a skirt gives way to a leg, compared with how far that steps. */
const STEPPED = 0.35;
/** How far ahead of the hand a long weapon may still touch the body, and in how many places to look. */
const SHAFT_AHEAD = 0.6;
const SHAFT_PARTS = 16;
/** How much further a long weapon leans past the body than away from it. */
const ASKEW = 1.3;

/** How far a fist that drums goes out and back, and up and down, in metres. */
const DRUM = { out: 0.3, up: 0.07 };

const AHEAD = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const ASIDE = new THREE.Vector3(0, 0, 1);

export interface WeaponHandsOptions {
    reach?: Reach;
    /** What they have in the right hand when it is empty, which their own model draws. */
    own?: Held;
    /** Whether their left hand has something of its own to do at rest, such as to hold up what their model draws. */
    isLeftBusy?: boolean;
    /**
     * Finds where a hand rests behind the back, in the space of the chest given. Returns false while there is no room
     * for it, such as in a saddle.
     */
    findBack?: (out: THREE.Vector3) => boolean;
    /** See `createMover`. */
    mostTurns?: number;
    legs?: LegCount;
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
    {
        reach = PERSON,
        own,
        isLeftBusy = false,
        createSpear,
        getTip,
        findBack,
        mostTurns = Infinity,
        legs = 2,
    }: WeaponHandsOptions = {},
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
    const mover = createMover({ mostTurns, legs });
    mover.hold({ main: own?.grip });
    let held: HeldWeapons = {};
    const size = reach.arm / PERSON.arm;
    const toBody = (x: number, y: number, z: number, to: THREE.Vector3) =>
        to.set(x * size, reach.shoulder + (y - PERSON.shoulder) * size, z * size);
    const [right, left, second] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const fromShoulder = new THREE.Vector3();
    const leftShoulder = new THREE.Vector3(0, reach.shoulder, -reach.wide / 2);
    const idle = { ...STANCE };
    const freeHand = createFreeHand();
    const spot = new THREE.Vector3();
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

    /** For how long the fists have drummed, see `Carriage.drum`. */
    let drummed = 0;
    /** How far a skirt still flies out. */
    let flared = 0;
    const [grip, low, out, along] = [
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
    ];
    /**
     * Swings the lower end of a long weapon that is only carried out of the skirt, away from the body, by as
     * little as it takes. While it is used, the move says where it points. Follows `point`.
     */
    const clearSkirt = (
        place: THREE.Object3D,
        hand: THREE.Vector3,
        behind: number,
        used: number,
    ) => {
        // As seen from the hips, where the skirt hangs, rather than from the chest.
        part.copy(bend).invert();
        grip.set(hand.x / size, PERSON.shoulder + (hand.y - reach.shoulder) / size, hand.z / size);
        grip.applyQuaternion(part);
        // To where the hand is, and past the body more than away from it, or else the upper end would
        // lean into the head.
        out.set(grip.x - ASKEW * grip.z, 0, grip.z + ASKEW * grip.x).normalize();
        // From the hand on, as its middle may be in the skirt while its end is out on the other side.
        // A leg that steps ahead or back takes the skirt along.
        const pushed = STEPPED * Math.abs(mover.shown.step);
        for (const far of [0.3, 0.6, 1]) {
            along.copy(AHEAD).applyQuaternion(aim);
            low.copy(grip).addScaledVector(along, -behind * far);
            const width = getSkirt(low.y, flared, pushed);
            const away = Math.hypot(low.x, low.z);
            if (away >= width) continue;
            const outside = Math.max(0, low.dot(out));
            const push = Math.sqrt(outside * outside + width * width - away * away) - outside;
            low.addScaledVector(out, push * (1 - used));
            aim.premultiply(part.setFromUnitVectors(along, low.subVectors(grip, low).normalize()));
        }
        place.quaternion.copy(bend).multiply(aim);
    };

    /**
     * Moves a hand aside as far as it takes for a long weapon to go past the body instead of through it, on
     * the side that it is on: to the right of where it points. Every move goes through here, so none has to
     * look out for it. Follows `point`.
     */
    const clearBody = (place: THREE.Object3D, hand: THREE.Vector3, behind: number) => {
        along.copy(AHEAD).applyQuaternion(place.quaternion);
        const flat = Math.hypot(along.x, along.z);
        // Upright, it has no side, and the hand is out of the body anyway.
        const level = ramp(flat, 0.2, 0.5);
        if (level <= 0) return;
        out.set(-along.z / flat, 0, along.x / flat);
        let most = 0;
        for (let part = 0; part <= SHAFT_PARTS; part++) {
            const far = -behind + ((behind + SHAFT_AHEAD) * part) / SHAFT_PARTS;
            low.copy(hand).addScaledVector(along, far).divideScalar(size);
            const y = low.y + PERSON.shoulder - reach.shoulder / size;
            const inside =
                ramp(y, TORSO.low - TORSO.soft, TORSO.low) *
                (1 - ramp(y, TORSO.high, TORSO.high + TORSO.soft));
            const width = TORSO.room * inside;
            const away = Math.hypot(low.x, low.z);
            if (away >= width) continue;
            const aside = low.x * out.x + low.z * out.z;
            // Hardly in the body on its other side, it may stay there.
            const share = 1 - Math.min(1, Math.max(0, -aside / width)) ** 2;
            const push = Math.sqrt(aside ** 2 + width ** 2 - away ** 2) - aside;
            most = Math.max(most, push * share);
        }
        hand.addScaledVector(out, most * level * size);
    };

    /** A weapon in the ground: where it went in, in the world, and how much the hands stay with it. */
    const stuck = {
        ...{ at: new THREE.Vector3(), turn: new THREE.Quaternion(), along: new THREE.Vector3() },
        ...{ weight: 0, pulled: 0, begun: -1, isLost: false },
    };
    const toChest = new THREE.Matrix4();
    const chestTurn = new THREE.Quaternion();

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
    const getRest = ({ grip }: Held): Rest => {
        const rest = RESTS[grip];
        return isLeftBusy && rest.alone ? { ...rest, ...rest.alone, both: 0 } : rest;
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
        /** How far the left elbow is dragged away from where it would be, while its hand rests. */
        dragged: freeHand.dragged as Readonly<THREE.Vector3>,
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
            const rest = held.main && getRest(held.main);
            takeIdle(rest, idleRight, 'right');
            takeIdle(held.off && RESTS[held.off.grip], idleLeft, 'left');
            if (!held.main && own) {
                const { yaw, pitch, roll } = RESTS[own.grip];
                Object.assign(idle, { rightYaw: yaw, rightPitch: pitch, rightRoll: roll });
            }
            idle.both = held.off ? 0 : (rest?.both ?? 0);
            const isFree = held.main?.freeHand === 'behindBack' && !held.off && !isLeftBusy;
            freeHand.update(step, isFree && findBack?.(spot) === true, mover.playing?.clip);
            Object.assign(idle, { turn: freeHand.turn, hips: freeHand.hips });
            const now = mover.update(pose, step, idle, facing);
            // The chest leans and turns with the move, but the weapon goes on pointing where it should.
            bend.setFromAxisAngle(ASIDE, now.lean - (getTip?.(now) ?? 0)).multiply(
                turn.setFromAxisAngle(UP, -now.turn),
            );
            // Cloth is slower to fall than to fly up.
            flared = Math.max(now.flare, flared * Math.exp(-Math.max(0, step) * FALLING));
            toBody(now.rightX, now.rightY, now.rightZ, right);
            toBody(now.leftX, now.leftY, now.leftZ, left);
            if (legs === 2 && now.drum > 0.001) {
                drummed += step;
                for (const [hand, side] of [
                    [right, 1],
                    [left, -1],
                ] as const) {
                    const { out, up } = getDrumBeat(drummed, side);
                    hand.x += (out - 0.5) * DRUM.out * now.drum * size;
                    hand.y += up * DRUM.up * now.drum * size;
                }
            }
            const holder = held.main ?? own;
            point(places.mainHand, now.rightYaw, now.rightPitch, now.rightRoll);
            const long = holder && LONG.includes(holder.grip) ? holder : undefined;
            if (long) {
                clearSkirt(places.mainHand, right, long.behind, now.used);
                clearBody(places.mainHand, right, long.behind);
            }
            point(places.offHand, now.leftYaw, now.leftPitch, now.leftRoll);
            if (holder && now.both > 0.001) {
                findSecond(holder);
                left.lerp(second, Math.min(1, now.both));
            }
            // What both hands hold moves out of the body with both of them.
            const [pushRight, pushLeft] = [getPush(right), getPush(left)];
            const shared = Math.max(pushRight, pushLeft) * Math.min(1, now.both);
            right.x += Math.max(pushRight, shared);
            left.x += Math.max(pushLeft, shared);
            if (long) {
                // Getting the hands out of the body may have put the rest of it there again.
                // One that is only carried is upright, and stays in the hands.
                grip.copy(right);
                clearBody(places.mainHand, right, long.behind);
                right.lerpVectors(grip, right, now.used);
                left.addScaledVector(grip.subVectors(right, grip), Math.min(1, now.both));
            }
            showThrown(places.mainHand, now.rightGone);
            showThrown(places.offHand, now.leftGone);
        },
        /**
         * Keeps the hands on a weapon that is stuck in the ground, see `Sticks`. Once the chest is where it
         * will be in this frame, and before the arms reach for the hands.
         */
        stick(step: number): void {
            const sticks = mover.playing?.clip.sticks;
            const at = mover.progress;
            const isIn = sticks !== undefined && at >= sticks.from && at < sticks.free;
            if (!isIn && stuck.weight <= 0) return;
            chest.updateWorldMatrix(true, false);
            chest.getWorldQuaternion(chestTurn);
            const { mainHand } = places;
            if (isIn && stuck.begun !== mover.begun) {
                stuck.at.copy(right).applyMatrix4(chest.matrixWorld);
                stuck.turn.copy(chestTurn).multiply(mainHand.quaternion);
                stuck.along.copy(AHEAD).applyQuaternion(stuck.turn);
                Object.assign(stuck, { weight: 1, pulled: 0, begun: mover.begun, isLost: false });
            }
            if (sticks && isIn)
                stuck.pulled =
                    sticks.pull * ease((at - sticks.until) / (sticks.free - sticks.until));
            const scale = chest.matrixWorld.getMaxScaleOnAxis();
            toChest.copy(chest.matrixWorld).invert();
            low.copy(stuck.at)
                .addScaledVector(stuck.along, -stuck.pulled * scale)
                .applyMatrix4(toChest);
            // Whoever walks off takes it along.
            if (low.distanceTo(right) > LET_GO.reach * size) stuck.isLost = true;
            if (!isIn || stuck.isLost) stuck.weight *= Math.exp(-step * LET_GO.rate);
            if (stuck.weight < 0.001) stuck.weight = 0;
            right.lerp(low, stuck.weight);
            mainHand.quaternion.slerp(chestTurn.invert().multiply(stuck.turn), stuck.weight);
            const holder = held.main ?? own;
            if (!holder || mover.shown.both <= 0.001) return;
            findSecond(holder);
            left.lerp(second, Math.min(1, mover.shown.both));
        },
        /** Puts an empty hand behind the back, as far as it has nothing better to do. Once the chest is where it will be. */
        rest(step: number): void {
            freeHand.follow(chest, size, step);
            if (freeHand.amount <= 0) return;
            findBack?.(spot);
            freeHand.place(left, spot, leftShoulder, size);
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
