import { SECONDS_PER_TICK } from './config.ts';
import type { ActorDef } from './content.ts';
import type { Actor, Vec2 } from './world.ts';

// Whoever is heavy turns with their weight: they begin slowly, gather way, and have to slow down again. So one whose
// target changes sides goes a little too far and comes back, and whoever gets around one has a moment at its back.

/** How someone turns with their weight. All angles are in radians. */
export interface HeavyTurn {
    /** How fast it gets, per second. */
    most: number;
    /** How quickly it gets there, and how quickly it is slowed again, per second squared. */
    gathers: number;
    brakes: number;
    /**
     * It begins a skill with where that goes this far from where it faces, as it swings all of itself rather than taking
     * aim, and it isn't turned there: only what it still turns while it winds up.
     */
    strikesWithin: number;
}

/** How someone turns with their weight, unless they turn evenly or at once. */
export const getHeavyTurn = ({ turnSpeed }: Pick<ActorDef, 'turnSpeed'>): HeavyTurn | undefined =>
    typeof turnSpeed === 'object' ? turnSpeed : undefined;

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** How much further someone turns who does nothing but slow down. */
const getRunOn = ({ turnRate = 0 }: Pick<Actor, 'turnRate'>, { brakes }: HeavyTurn): number =>
    (turnRate * Math.abs(turnRate)) / (2 * brakes);

/** The way to a point, or undefined for their own feet. */
const getWay = ({ position }: Pick<Actor, 'position'>, aim: Vec2): number | undefined => {
    const [x, y] = [aim.x - position.x, aim.y - position.y];
    return Math.hypot(x, y) > 0.01 ? Math.atan2(y, x) : undefined;
};

/** How far off a point is from where someone will face once they have slowed down. */
export function getHeavyTurnTo(actor: Actor, aim: Vec2, turn: HeavyTurn): number {
    const way = getWay(actor, aim);
    return way === undefined ? 0 : Math.abs(wrap(way - actor.facing - getRunOn(actor, turn)));
}

/** The most that someone may turn per tick with so far to go, so that they can still stop there. */
function getFastest(left: number, brakes: number): number {
    const slower = brakes * SECONDS_PER_TICK;
    const inTime = slower * (Math.sqrt(0.25 + (2 * left) / (slower * SECONDS_PER_TICK)) - 0.5);
    return Math.min(inTime, left / SECONDS_PER_TICK);
}

/**
 * Turns someone towards a point for one tick, at most as fast as `most` says. Without a point they only slow down. They
 * go on the way that they are turning already, if it is the shorter one from where they would come to a stop.
 */
export function turnHeavily(
    actor: Actor,
    aim: Vec2 | undefined,
    turn: HeavyTurn,
    most = turn.most,
): void {
    const { turnRate = 0, facing } = actor;
    const way = aim && getWay(actor, aim);
    const runOn = getRunOn(actor, turn);
    const left = way === undefined ? 0 : wrap(way - facing - runOn) + runOn;
    const wanted = Math.sign(left) * Math.min(most, getFastest(Math.abs(left), turn.brakes));
    const isSlowing = wanted * turnRate < 0 || Math.abs(wanted) < Math.abs(turnRate);
    const change = (isSlowing ? turn.brakes : turn.gathers) * SECONDS_PER_TICK;
    const rate = turnRate + Math.max(-change, Math.min(change, wanted - turnRate));
    actor.facing = wrap(facing + rate * SECONDS_PER_TICK);
    if (rate === 0) delete actor.turnRate;
    else actor.turnRate = rate;
}
