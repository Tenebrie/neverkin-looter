import type { Ground, Route } from './ground.ts';
import { hashToFloat } from './rng.ts';
import { TICK_RATE } from './config.ts';
import type { Actor, Vec2 } from './world.ts';

// How those move who wait for their turn to attack, see `auction.ts`. They go by whims of a second or two,
// each one clear move and then a moment of standing, so that nobody jitters and nobody stands for long.

/** What someone who waits goes by. */
interface Surroundings {
    actor: Actor;
    target: Actor;
    /** The way to the target, which is direct. */
    route: Route;
    ground: Ground;
    tick: number;
    radius: number;
    /** How far the two are apart when they touch. */
    touching: number;
}

/** Seconds that a whim lasts. Each has a length of its own, so that a crowd never changes its mind together. */
const WHIM_SECONDS = [1.5, 2.4] as const;
/** What those do in turns who fight up close. */
const WHIMS = ['circle', 'feint', 'circle', 'stay', 'feint', 'circle'] as const;
/** How far away those circle who fight up close, beyond touching. */
const RING = [1.5, 3.2] as const;
/** From further away than this, beyond touching, they come closer first. */
export const RING_REACH = 6;
/** The first part of each whim, spent beside the target, and how close to touching that is. */
const CLOSE = {
    circle: { until: 0, gap: 0 },
    stay: { until: 0.6, gap: 0.5 },
    feint: { until: 0.4, gap: 0.7 },
} as const satisfies Record<(typeof WHIMS)[number], { until: number; gap: number }>;
/** The part of a walk after which they stand. */
const WALK_UNTIL = 0.85;
/** How fast they circle, as a share of how fast they come at someone. */
const CIRCLING_PACE = 0.8;
/** The part of a whim in which it may still turn someone around who is walking the other way. */
const TURN_UNTIL = 0.1;
/** Slower than this, in units per second, nobody is walking either way. */
const WALKING = 1;
/** How far ahead they look for walls, and how far for anything else in their way. */
const LOOK_AHEAD = 1.2;
const NEXT_STEP = 0.4;

const STILL = { x: 0, y: 0 };

const within = ([least, most]: readonly [number, number], roll: number) =>
    least + (most - least) * roll;

/** How many whims someone has had, and how much of this one is over, from 0 to 1. */
function getWhim({ id }: Actor, tick: number): { index: number; part: number } {
    const length = within(WHIM_SECONDS, hashToFloat(id, 5)) * TICK_RATE;
    const at = tick / length + hashToFloat(id, 6);
    return { index: Math.floor(at), part: at % 1 };
}

/** Walks around the target towards a distance, or another way if something is in between. */
function circle(
    { actor, route, ground, radius }: Surroundings,
    { index, part }: { index: number; part: number },
    distance: number,
    isGood: (spot: Vec2) => boolean = () => true,
): Vec2 {
    const { position, velocity, id } = actor;
    const out = { x: -route.direction.x, y: -route.direction.y };
    const outwards = Math.max(-1, Math.min(1, distance - route.distance));
    const towards = (side: number): Vec2 => {
        const [x, y] = [out.x * outwards - out.y * side, out.y * outwards + out.x * side];
        // Of someone right on top of another, there is no way around.
        const length = Math.hypot(x, y) || 1;
        return { x: x / length, y: y / length };
    };
    const isFree = ({ x, y }: Vec2, isPicky: boolean) => {
        const spotIn = (ahead: number): Vec2 => ({
            x: position.x + x * ahead,
            y: position.y + y * ahead,
        });
        const far = spotIn(radius + LOOK_AHEAD);
        if (!ground.isOpen(far) || (isPicky && !isGood(far))) return false;
        // Also what stands around, which only this knows of.
        const near = spotIn(NEXT_STEP);
        const body = { position: { ...near }, velocity: { x: 0, y: 0 } };
        ground.confine(body, radius);
        return Math.hypot(body.position.x - near.x, body.position.y - near.y) < NEXT_STEP / 2;
    };
    const sideways = velocity.y * out.x - velocity.x * out.y;
    const isWalking = part > TURN_UNTIL && Math.abs(sideways) > WALKING;
    const wanted = hashToFloat(id, index, 7) < 0.5 ? -1 : 1;
    const side = isWalking ? Math.sign(sideways) : wanted;
    // Out of a corner by whichever way there is, also past the target.
    const ways = [towards(side), towards(-side), out, route.direction];
    const way = ways.find((one) => isFree(one, true)) ?? ways.find((one) => isFree(one, false));
    return way ? { x: way.x * CIRCLING_PACE, y: way.y * CIRCLING_PACE } : STILL;
}

/** For those who fight up close: they circle, stay beside someone, and dash in and out again. */
export function prowl(around: Surroundings): Vec2 {
    const { actor, route, touching, tick } = around;
    const whim = getWhim(actor, tick);
    const kind = WHIMS[(whim.index + actor.id) % WHIMS.length] ?? 'circle';
    const { until, gap } = CLOSE[kind];
    if (whim.part < until) return route.distance > touching + gap ? route.direction : STILL;
    if (kind === 'circle' && whim.part > WALK_UNTIL) return STILL;
    const ring = touching + within(RING, hashToFloat(actor.id, whim.index, 8));
    return circle(around, whim, ring);
}

/** For those who attack from afar: they walk to another spot from which they see the target. */
export function changeSpot(
    around: Surroundings,
    { least, most }: { least: number; most: number },
): Vec2 {
    const { actor, target, route, ground, radius, tick } = around;
    const { distance, direction } = route;
    if (distance > most) return direction;
    const whim = getWhim(actor, tick);
    const isInSight = (spot: Vec2) => ground.route(spot, target.position, radius)?.direct === true;
    const isClose = distance < least;
    if (!isClose && whim.part > WALK_UNTIL) return STILL;
    const wanted = within([least, most], 0.15 + 0.6 * hashToFloat(actor.id, whim.index, 8));
    return circle(around, whim, isClose ? least + 1 : wanted, isInSight);
}
