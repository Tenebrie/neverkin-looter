import type { MeleeMove, Move, RangedMove } from '../../../../sim/vfx.ts';

/**
 * How moves are written down, for every body with two arms. All of it is as seen from the hips, with x
 * ahead, y up and z to the right, in metres and radians, in the proportions of a person who holds their
 * weapon in the right hand. For the left hand it is mirrored, and other bodies translate it.
 */

/** Ways to hold a weapon, and which kinds of moves each is for. Weapons that are held alike move alike. */
export const GRIPS = {
    blade: ['melee'],
    pole: ['melee'],
    fist: ['melee'],
    handgun: ['ranged'],
    longGun: ['ranged'],
    staff: ['ranged'],
    deck: ['melee', 'ranged'],
    needle: ['melee', 'ranged'],
} as const satisfies Record<string, readonly ('melee' | 'ranged')[]>;
export type Grip = keyof typeof GRIPS;
type GripFor<Kind extends 'melee' | 'ranged'> = {
    [Name in Grip]: Kind extends (typeof GRIPS)[Name][number] ? Name : never;
}[Grip];
export type MeleeGrip = GripFor<'melee'>;
export type RangedGrip = GripFor<'ranged'>;

export type Place = readonly [x: number, y: number, z: number];

/** Where the hands and the weapon are. */
export interface Hold {
    /** Where the hand that does it is, on the weapon's grip. It turns along with the chest. */
    hand: Place;
    /** Where the other hand is, unless it is on the weapon too. Left alone if no moment says so. */
    other: Place;
    /** Where the weapon points: to the left and up from straight ahead, whatever the chest does. */
    yaw: number;
    pitch: number;
    /** How far the weapon is turned around itself, such as for the edge of a blade. */
    roll: number;
    /** How much the other hand is on the weapon, from 0 to 1. */
    both: number;
}

/** What the whole body does. All of it is 0 at rest. */
export interface Carriage {
    /** How far the chest turns to the left. The hips turn along, a little ahead of it. */
    turn: number;
    /** How far they lean ahead. */
    lean: number;
    /** How far the head is bent down. Otherwise it stays on the target, whatever the rest does. */
    bow: number;
    /** How much lower the hips are. The knees bend for it, and feet stay on the ground. */
    sink: number;
    /** How far the hips move ahead over the feet, to put their weight into it. */
    shift: number;
    /** How far apart the feet are, with the one on the side of the weapon ahead, or behind if negative. */
    step: number;
    /** How far they are off the ground, feet and all. Below 0, four legs bend for it. */
    rise: number;
    /** How often they turn around themselves to the left. It ends on a whole number. */
    spin: number;
    /** How far the other leg is raised ahead, or behind them if negative, and how far its knee is bent. */
    raise: number;
    knee: number;
    /** How much the legs do this even while they get moved along, instead of running, from 0 to 1. */
    legs: number;
    /** How far a body with four legs goes up on its hind ones, or on its front ones if negative. */
    rear: number;
    /**
     * How far a body with four legs strikes out ahead with a front hoof, from 0 to 1: the one on the side
     * of the weapon, or the other one if negative. It has to `rear` for that.
     */
    paw: number;
    /**
     * How much both of them go like on a small punching bag, from 0 to 1, for as long as it lasts. Of two legs,
     * the fists do.
     */
    drum: number;
    /** How far a dress flies out, from 0 to 1. */
    flare: number;
}

/**
 * A moment of a move: `at` goes from -1, as it begins, over 0, as it hits, to 1, as it ends. Everything
 * runs smoothly through all moments that name it, so each only says what matters then. A move starts at
 * rest by itself, and begins to go back to rest after its last moment.
 */
export type Moment = { at: number } & Partial<Hold & Carriage>;
export type CarriageMoment = { at: number } & Partial<Carriage>;

/** What leaves the hand, by how it is held, and at which moments. There is a new one before each. */
export interface Throws {
    /** Whoever holds nothing like a pole conjures a spear. */
    what: 'pole' | 'needle';
    at: readonly number[];
}

interface BaseMove {
    /**
     * What comes instead if the same is done again soon, such as a slash from the other side. It may
     * name what follows it in turn.
     */
    then?: Move;
    throws?: Throws;
}

/**
 * A weapon that gets stuck in the ground. From `from` until `until` it stays where it is, and the hands on it,
 * whatever the body does. Until `free` it is pulled out again the way it went in, by `pull` metres.
 */
export interface Sticks {
    grips: readonly Grip[];
    from: number;
    until: number;
    free: number;
    pull: number;
}

/** With a weapon: what the body does with any of them, and what the hands do with each. */
export interface WeaponMove<OfGrip extends Grip> extends BaseMove {
    sticks?: Sticks;
    body: readonly CarriageMoment[];
    /** What bodies with four legs do differently. It goes before `body`, one number at a time. */
    bodyOnFourLegs?: readonly CarriageMoment[];
    /** What one says about the body goes before both. */
    hands: Readonly<Record<OfGrip, readonly Moment[]>>;
}
/** The same whatever they hold. Long weapons are carried upright meanwhile. */
export interface FreeMove extends BaseMove {
    moments: readonly Moment[];
    /** What bodies with four legs do instead, such as using a hoof for it. */
    onFourLegs?: readonly Moment[];
}
export type AnyMove = WeaponMove<MeleeGrip> | WeaponMove<RangedGrip> | FreeMove;
export type MeleeMoves = Readonly<Record<MeleeMove, WeaponMove<MeleeGrip>>>;
export type RangedMoves = Readonly<Record<RangedMove, WeaponMove<RangedGrip>>>;

/** How a weapon is held while nothing is done with it. */
export interface Rest extends Omit<Hold, 'other'> {
    /** Where it points while its hand does something else, for a free move. */
    carried: { yaw: number; pitch: number; roll: number };
    /** How it is held instead by someone whose left hand has something of its own to do. Only for what takes both. */
    alone?: Omit<Hold, 'other' | 'both'>;
}
export const RESTS: Readonly<Record<Grip, Rest>> = {
    // Low at the side, with the point ahead and a little up.
    blade: {
        ...{ hand: [0.2, 0.02, 0.3], yaw: 0.15, pitch: 0.45, roll: 0, both: 0 },
        carried: { yaw: 0, pitch: 0.5, roll: 0.4 },
    },
    // Across the body in both hands, with the point ahead.
    pole: {
        ...{ hand: [-0.05, 0.26, 0.25], yaw: 0, pitch: 0.06, roll: 0, both: 1 },
        carried: { yaw: 0.2, pitch: 1.25, roll: 0 },
        alone: { hand: [0.28, 0.2, 0.32], yaw: 0, pitch: 1.42, roll: 0 },
    },
    // An empty hand, hanging at the side.
    fist: {
        ...{ hand: [0.05, -0.04, 0.29], yaw: 0, pitch: 0, roll: 0, both: 0 },
        carried: { yaw: 0, pitch: 0, roll: 0 },
    },
    // Beside the hip, pointing down and ahead.
    handgun: {
        ...{ hand: [0.2, 0.06, 0.27], yaw: 0.1, pitch: -0.55, roll: 0, both: 0 },
        carried: { yaw: 0, pitch: 0.7, roll: 0 },
    },
    // Across the body in both hands, with the muzzle ahead of the other foot and down.
    longGun: {
        ...{ hand: [0.1, 0.2, 0.22], yaw: 0.6, pitch: -0.3, roll: 0, both: 1 },
        carried: { yaw: 0.1, pitch: 0.95, roll: 0 },
        alone: { hand: [0.24, 0.08, 0.31], yaw: -0.05, pitch: 1.15, roll: 0 },
    },
    // Upright beside them, as one leans on it.
    staff: {
        ...{ hand: [0.28, 0.2, 0.32], yaw: 0, pitch: 1.42, roll: 0, both: 0 },
        carried: { yaw: 0.1, pitch: 1.3, roll: 0 },
    },
    // In front of them, with the pictures towards them, as one looks through a hand of cards.
    deck: {
        ...{ hand: [0.26, 0.16, 0.24], yaw: 0.5, pitch: 0.95, roll: 1.2, both: 0 },
        carried: { yaw: 0.2, pitch: 0.7, roll: 1.2 },
    },
    // Down along the leg, between two fingers.
    needle: {
        ...{ hand: [0.1, 0, 0.31], yaw: 0, pitch: -1.05, roll: 0, both: 0 },
        carried: { yaw: 0, pitch: 0, roll: 0 },
    },
};
