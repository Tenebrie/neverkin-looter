import type * as THREE from 'three/webgpu';
import { EFFECT_SECONDS } from '../renderer.ts';
import type { Stage } from './stage.ts';
import type { EffectView } from '../renderer.ts';

type Value = THREE.Node<'float'>;

/** Seconds that a blade takes from where its swing begins to where that ends. */
export const SWEEP_SECONDS = EFFECT_SECONDS.slash / 2.6;
/**
 * The part of the arc that it has passed as the effect begins, as a weapon is in the middle of its move when it hits, and
 * the part that it gets to, which is past the end so that all of that is swept.
 */
const PASSED = { atFirst: 0.18, atLast: 1.15 };
/** Seconds in which what comes off the weapon rolls out to the edge of the attack. */
export const ROLL_SECONDS = 0.075;
/** Seconds that the push of a thrust takes to the end of its reach. */
export const THRUST_SECONDS = 0.07;

/** How much of its arc a blade has passed after so many seconds, from 0 to a little over 1. It slows down towards the end. */
export const getPassed = (seconds: number): number => {
    const { atFirst, atLast } = PASSED;
    return atFirst + (atLast - atFirst) * (1 - (1 - Math.min(1, seconds / SWEEP_SECONDS)) ** 2);
};

/** After how many seconds a blade gets to a part of its arc, from 0 to 1: the other way around. */
export const getSecondsUntil = (part: number): number => {
    const { atFirst, atLast } = PASSED;
    const done = Math.min(1, Math.max(0, (part - atFirst) / (atLast - atFirst)));
    return (1 - Math.sqrt(1 - done)) * SWEEP_SECONDS;
};
/** How far out a blade itself gets, in metres, and as a part of its attack. What comes off it gets to the rest. */
const BLADE_REACH = { most: 1.8, part: 0.7 };
/** How many seconds what comes off a blade takes to get so far away, in a swing with this radius. */
export const getRollSeconds = (away: number, radius: number): number => {
    const reach = Math.min(BLADE_REACH.most, radius * BLADE_REACH.part);
    const out = Math.min(1, Math.max(0, (away - reach) / Math.max(0.1, radius - reach)));
    return (1 - Math.cbrt(1 - out)) * ROLL_SECONDS;
};
/** How far a thrust has got after so many seconds, from 0 to 1. */
export const getThrust = (seconds: number): number =>
    1 - (1 - Math.min(1, seconds / THRUST_SECONDS)) ** 2;
/** The same for a thrust that has to get to a part of its way. */
export const getThrustAt = (part: number): number =>
    (1 - Math.sqrt(1 - Math.min(1, Math.max(0, part)))) * THRUST_SECONDS;

/** How much of its arc a blade has passed, in a shader. */
export const passedAfter = (seconds: Value): Value => {
    const left = seconds.div(SWEEP_SECONDS).clamp(0, 1).oneMinus();
    return left
        .mul(left)
        .oneMinus()
        .mul(PASSED.atLast - PASSED.atFirst)
        .add(PASSED.atFirst);
};

/** After how many seconds it passes a part of its arc, in a shader. */
export const secondsUntil = (part: Value): Value => {
    const { atFirst, atLast } = PASSED;
    const done = part
        .sub(atFirst)
        .div(atLast - atFirst)
        .clamp(0, 1);
    return done.oneMinus().max(0).sqrt().oneMinus().mul(SWEEP_SECONDS);
};

/** How far from the weapon to the edge something has rolled out this long after the blade was there, from 0 to 1. */
export const rolledOut = (since: Value): Value => {
    const left = since.div(ROLL_SECONDS).clamp(0, 1).oneMinus();
    return left.mul(left).mul(left).oneMinus();
};

/** How far the push of a thrust has got, from 0 to 1, and when it gets to a part of its way. */
export const thrustAfter = (seconds: Value): Value => {
    const left = seconds.div(THRUST_SECONDS).clamp(0, 1).oneMinus();
    return left.mul(left).oneMinus();
};
export const secondsUntilThrust = (part: Value): Value =>
    part.clamp(0, 1).oneMinus().sqrt().oneMinus().mul(THRUST_SECONDS);

/** Seconds that a push takes to roll over all of a circle. It is heavier than a blade, and so slower. */
const PUSH_SECONDS = 0.23;

/** When a push gets to a part of its way, from 0 to 1. */
export const secondsUntilPush = (part: Value): Value =>
    part.clamp(0, 1).oneMinus().sqrt().oneMinus().mul(PUSH_SECONDS);

/** The weapon that a swing comes from, as seen from its user. */
export interface SwungWeapon {
    /** How far away it ends, on the ground, and how high that is. */
    reach: number;
    height: number;
    /** The part of the arc that it has passed by now, from 0 to 1. */
    passed: number;
}

/** For whoever has no hands, or for a skill that isn't done with a weapon. */
const NO_WEAPON = { reach: 1.05, height: 1.2 };
/** The part of an arc that a weapon has passed that is so far aside from its middle, in radians, as it goes this way. */
export const getPartAt = (aside: number, way: 1 | -1, arc: number): number =>
    (Math.atan2(Math.sin(aside), Math.cos(aside)) * way) / arc + 0.5;
/** An arc wider than this is a whole turn, and there is no telling which of its sides a weapon is on. */
export const WHOLE_TURN = Math.PI * 1.5;

/**
 * Follows the weapon of whoever swings it. Where it was as the swing began stays, so that whatever comes off it stays where
 * it was made. Call what it returns every frame, with the seconds since then.
 */
export function followWeapon(stage: Stage, effect: EffectView, turn: 1 | -1) {
    const { user, isLeft, facing, arc, position, radius } = effect;
    const findEnd = stage.watchWeaponEnd(isLeft ? 'offHand' : undefined);
    const find = () => (user === undefined ? undefined : findEnd({ follows: user, facing }));
    const first = find()?.tip;
    const at = first && Math.hypot(first.x - position.x, first.z - position.y);
    const weapon: SwungWeapon = {
        reach: Math.min(radius * 0.7, Math.max(0.6, at ?? NO_WEAPON.reach)),
        height: Math.min(1.8, Math.max(0.4, first?.y ?? NO_WEAPON.height)),
        passed: 0,
    };
    return (seconds: number): SwungWeapon => {
        const tip = arc < WHOLE_TURN ? find()?.tip : undefined;
        let passed = getPassed(seconds);
        if (tip) {
            const angle = Math.atan2(tip.z - position.y, tip.x - position.x) - facing;
            passed = Math.max(passed, Math.min(1, getPartAt(angle, turn, arc)));
        }
        weapon.passed = Math.max(weapon.passed, passed);
        return weapon;
    };
}
