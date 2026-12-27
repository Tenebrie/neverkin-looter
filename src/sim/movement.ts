import { getRadius, isHeavy } from './actorStats.ts';
import { SECONDS_PER_TICK } from './config.ts';
import type { ActorDef, Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { Ground } from './ground.ts';
import { getSkillDef } from './content.ts';
import type { Actor, Handling, Vec2, World } from './world.ts';

/** Returns whether there was anywhere to turn to. */
export function aimActor(actor: Actor, aim: Vec2): boolean {
    const x = aim.x - actor.position.x;
    const y = aim.y - actor.position.y;
    // Aiming at your own feet has no direction, so keep the current one.
    if (Math.hypot(x, y) <= 0.01) return false;
    actor.facing = Math.atan2(y, x);
    return true;
}

/**
 * Turns towards a point for one tick, at most this many radians per second. Returns whether there was
 * anywhere to turn to.
 */
export function turnActor(actor: Actor, { x, y }: Vec2, speed: number): boolean {
    const [toX, toY] = [x - actor.position.x, y - actor.position.y];
    if (Math.hypot(toX, toY) <= 0.01) return false;
    const turn = Math.atan2(toY, toX) - actor.facing;
    const shortest = Math.atan2(Math.sin(turn), Math.cos(turn));
    const most = speed * SECONDS_PER_TICK;
    const facing = actor.facing + Math.max(-most, Math.min(most, shortest));
    actor.facing = Math.atan2(Math.sin(facing), Math.cos(facing));
    return true;
}

/** How far an actor would have to turn to face a point, in radians. Zero for its own feet. */
export function getTurnTo(actor: Actor, { x, y }: Vec2): number {
    const [toX, toY] = [x - actor.position.x, y - actor.position.y];
    if (Math.hypot(toX, toY) <= 0.01) return 0;
    const turn = Math.atan2(toY, toX) - actor.facing;
    return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
}

/** Moves one actor by one tick. */
export function moveActor(
    actor: Actor,
    move: Vec2 | undefined,
    def: ActorDef,
    ground: Ground,
    speedFactor = 1,
    { acceleration = def.acceleration, braking = def.braking ?? acceleration }: Handling = {},
): void {
    if (def.fixed) return;
    const { velocity } = actor;

    const moveX = move?.x ?? 0;
    const moveY = move?.y ?? 0;
    const speed = (def.moveSpeed * speedFactor) / Math.max(1, Math.hypot(moveX, moveY));
    const [wantedX, wantedY] = [moveX * speed, moveY * speed];
    const changeX = wantedX - velocity.x;
    const changeY = wantedY - velocity.y;
    const change = Math.hypot(changeX, changeY);
    // Whatever takes away from how fast it goes the way it goes, such as turning, is braking.
    const isSpeedingUp =
        wantedX * velocity.x + wantedY * velocity.y >= velocity.x ** 2 + velocity.y ** 2;
    const maxChange = (isSpeedingUp ? acceleration : braking) * SECONDS_PER_TICK;
    const applied = change > maxChange ? maxChange / change : 1;
    velocity.x += changeX * applied;
    velocity.y += changeY * applied;
    advance(actor, def, ground);
}

/**
 * Bends the way of a dash for one tick: moving sideways to it bends it the most, at this many radians
 * per second, and moving along it or straight back not at all.
 */
export function bendHeading(heading: number, move: Vec2 | undefined, steering: number): number {
    if (!move || (move.x === 0 && move.y === 0)) return heading;
    const sideways = Math.sin(Math.atan2(move.y, move.x) - heading);
    return toHeading(heading + sideways * steering * SECONDS_PER_TICK);
}

/** The same angle, from 0 up to a full turn, as in `Action.heading`. */
export const toHeading = (angle: number): number =>
    ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

/** How much of its speed something has lost that went this way, as a share from 0 to 1. */
const getLostShare = ({ x, y }: Vec2, ahead: Vec2, speed: number): number =>
    Math.min(1, Math.max(0, 1 - (x * ahead.x + y * ahead.y) / speed));

/**
 * Losing this share of its speed to something solid, whatever rolls has run into it, rather than along it. That is
 * anything it meets at an angle of 45 degrees or more.
 */
export const ROLL_STOPS_AT = 0.5;

/**
 * Where something of this radius ends that rolls along the ground from one place to another: there, or where it runs
 * into something solid or comes to water. It slides along whatever it only grazes, as a dash does.
 */
export function findRollEnd(
    ground: Pick<Ground, 'confine'>,
    from: Vec2,
    to: Vec2,
    radius: number,
): Vec2 {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length <= 0) return { ...from };
    const ahead = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
    const body = { position: { ...from }, velocity: { ...ahead } };
    const steps = Math.min(MAX_STEPS, Math.ceil(length / (radius * STEP_PER_RADIUS)));
    for (let step = 0; step < steps; step++) {
        body.velocity = { ...ahead };
        body.position.x += (ahead.x * length) / steps;
        body.position.y += (ahead.y * length) / steps;
        ground.confine(body, radius);
        if (getLostShare(body.velocity, ahead, 1) >= ROLL_STOPS_AT) break;
    }
    return body.position;
}

/**
 * Moves one actor by one tick at exactly this speed, whichever way it faces. Walking goes on from
 * there. Notes what it runs into, see `Actor.impact`.
 */
export function dashActor(
    actor: Actor,
    { heading, speed }: { heading: number; speed: number },
    def: ActorDef,
    ground: Ground,
): void {
    if (def.fixed) return;
    const ahead = { x: Math.cos(heading), y: Math.sin(heading) };
    actor.velocity = { x: ahead.x * speed, y: ahead.y * speed };
    advance(actor, def, ground);
    // Whatever is solid takes away the speed towards it.
    const lost = speed > 0 ? getLostShare(actor.velocity, ahead, speed) : 0;
    const before = actor.impact?.luck === actor.luck ? actor.impact.share : 0;
    actor.impact = { luck: actor.luck, share: Math.max(before, lost) };
}

/** Moves one actor by one tick through the air, past anything on the ground. */
export function flyActor(actor: Actor, by: Vec2): void {
    actor.position.x += by.x;
    actor.position.y += by.y;
    actor.velocity = { x: by.x / SECONDS_PER_TICK, y: by.y / SECONDS_PER_TICK };
}

/** How long someone who has landed may take to run out their speed, in ticks. */
export const RUN_OUT_TICKS = 40;
/** How much of its speed is lost each second, as a multiple of it, and the least, in world units per second. */
const RUN_OUT = { share: 7, least: 14 };

/** How hard someone brakes who has landed: softer the slower they already are, so that they come to rest. */
export const getRunOutBraking = ({ velocity: { x, y } }: Pick<Actor, 'velocity'>): number =>
    Math.max(RUN_OUT.least, Math.hypot(x, y) * RUN_OUT.share);

/** One more tick of it. False once it is over, also as soon as they want to go elsewhere. */
export function runOut(actor: Actor, move: Vec2 | undefined): boolean {
    const left = (actor.runOut ?? 0) - 1;
    const { x, y } = actor.velocity;
    const isMoving = move !== undefined && (move.x !== 0 || move.y !== 0);
    // More than about 60 degrees aside.
    const goesElsewhere =
        isMoving && move.x * x + move.y * y < 0.5 * Math.hypot(move.x, move.y) * Math.hypot(x, y);
    actor.runOut = left;
    return left > 0 && !goesElsewhere;
}

/** Moves one actor by one tick of being dragged. It stops where the drag ends, without sliding on. */
export function dragActor(
    actor: Actor,
    drag: NonNullable<Actor['drag']>,
    def: ActorDef,
    ground: Ground,
): void {
    const { velocity, ticksLeft } = drag;
    if (ticksLeft > 1) actor.drag = { ...drag, ticksLeft: ticksLeft - 1 };
    else delete actor.drag;
    actor.velocity = { ...velocity };
    advance(actor, def, ground);
    if (!actor.drag) actor.velocity = { x: 0, y: 0 };
}

/** How far someone gets out of the way of a landing in one tick. They have a whole leap for it. */
const MAKES_ROOM = 0.12;
/** The furthest a body moves between two looks at the walls, as a part of its radius. */
const STEP_PER_RADIUS = 0.5;
/** The most looks at the walls in one move, however far it goes. Far more than any push needs. */
const MAX_STEPS = 256;

function advance(actor: Actor, def: ActorDef, ground: Ground): void {
    const by = { x: actor.velocity.x * SECONDS_PER_TICK, y: actor.velocity.y * SECONDS_PER_TICK };
    slide(actor, by, def.radius, ground);
}

/**
 * Moves a body by this much, and stops it at anything solid on the way. It goes in steps shorter than
 * its radius, so however fast it is pushed, it never ends up inside a wall or past it. A move that is
 * no number, such as one that takes no time, stops it where it is instead.
 */
export function slide(
    body: { position: Vec2; velocity: Vec2 },
    by: Vec2,
    radius: number,
    ground: Ground,
): void {
    const length = Math.hypot(by.x, by.y);
    if (!Number.isFinite(length)) {
        body.velocity.x = 0;
        body.velocity.y = 0;
        return;
    }
    const steps = Math.min(
        MAX_STEPS,
        Math.max(1, Math.ceil(length / (Math.max(radius, 0.05) * STEP_PER_RADIUS))),
    );
    for (let step = 0; step < steps; step++) {
        body.position.x += by.x / steps;
        body.position.y += by.y / steps;
        ground.confine(body, radius);
    }
}

/**
 * Pushes overlapping actors apart, for those whose definition asks for it. The larger one gives way
 * less, by how much ground each covers, so that a crowd of small ones doesn't shove a boss around. All but
 * the heavy also make room where someone is about to land.
 */
export function spreadActors(world: World, content: Content, ground: Ground): void {
    const crowd = world.actors
        .filter(
            (actor) =>
                actor.health > 0 &&
                actor.ridesOn === undefined &&
                actor.carriedBy === undefined &&
                getActorDef(content, actor).spreads,
        )
        .map((actor) => ({
            actor,
            radius: getRadius(content, actor),
            // Whom nobody can push has the others make room.
            isFirm: getActorDef(content, actor).pushedBy === 0,
        }));

    /** Where those who are in the air come down. */
    const landings = world.actors.flatMap((actor) => {
        const { action } = actor;
        if (actor.health <= 0 || actor.ridesOn !== undefined || !action) return [];
        const isLeaping = getSkillDef(content, action.skill).carries?.by === 'leap';
        return isLeaping ? [{ spot: action.aim, radius: getRadius(content, actor), actor }] : [];
    });

    const starts = crowd.map(({ actor }) => ({ ...actor.position }));
    for (const [index, a] of crowd.entries()) {
        for (const b of crowd.slice(index + 1)) {
            const x = b.actor.position.x - a.actor.position.x;
            const y = b.actor.position.y - a.actor.position.y;
            const distance = Math.hypot(x, y);
            const overlap = a.radius + b.radius - distance;
            if (overlap <= 0) continue;
            // Actors on exactly the same spot have no direction to part in, so pick one.
            const pushX = (distance > 0 ? x / distance : 1) * overlap;
            const pushY = (distance > 0 ? y / distance : 0) * overlap;
            const share =
                a.isFirm === b.isFirm
                    ? b.radius ** 2 / (a.radius ** 2 + b.radius ** 2)
                    : Number(b.isFirm);
            a.actor.position.x -= pushX * share;
            a.actor.position.y -= pushY * share;
            b.actor.position.x += pushX * (1 - share);
            b.actor.position.y += pushY * (1 - share);
        }
    }
    for (const { actor, radius } of crowd)
        for (const landing of landings) {
            if (landing.actor === actor || isHeavy(content, actor)) continue;
            const { position } = actor;
            const [x, y] = [position.x - landing.spot.x, position.y - landing.spot.y];
            const distance = Math.hypot(x, y);
            const reach = radius + landing.radius;
            if (distance >= reach) continue;
            const by = Math.min(MAKES_ROOM, reach - distance);
            position.x += (distance > 0 ? x / distance : 1) * by;
            position.y += (distance > 0 ? y / distance : 0) * by;
        }
    // Moved back and then along the way, so that nobody is squeezed through a wall.
    for (const [index, { actor, radius }] of crowd.entries()) {
        const start = starts[index] ?? actor.position;
        const by = { x: actor.position.x - start.x, y: actor.position.y - start.y };
        actor.position.x = start.x;
        actor.position.y = start.y;
        slide(actor, by, radius, ground);
    }
}
