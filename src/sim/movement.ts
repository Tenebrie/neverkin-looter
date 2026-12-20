import { getRadius } from './actorStats.ts';
import { SECONDS_PER_TICK } from './config.ts';
import type { ActorDef, Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { Ground } from './ground.ts';
import type { Actor, Vec2, World } from './world.ts';

/** Returns whether there was anywhere to turn to. */
export function aimActor(actor: Actor, aim: Vec2): boolean {
    const x = aim.x - actor.position.x;
    const y = aim.y - actor.position.y;
    // Aiming at your own feet has no direction, so keep the current one.
    if (Math.hypot(x, y) <= 0.01) return false;
    actor.facing = Math.atan2(y, x);
    return true;
}

/** Turns towards a point for one tick, at most this many radians per second. */
export function turnActor(actor: Actor, { x, y }: Vec2, speed: number): void {
    const [toX, toY] = [x - actor.position.x, y - actor.position.y];
    if (Math.hypot(toX, toY) <= 0.01) return;
    const turn = Math.atan2(toY, toX) - actor.facing;
    const shortest = Math.atan2(Math.sin(turn), Math.cos(turn));
    const most = speed * SECONDS_PER_TICK;
    const facing = actor.facing + Math.max(-most, Math.min(most, shortest));
    actor.facing = Math.atan2(Math.sin(facing), Math.cos(facing));
}

/** Moves one actor by one tick. */
export function moveActor(
    actor: Actor,
    move: Vec2 | undefined,
    def: ActorDef,
    ground: Ground,
    speedFactor = 1,
): void {
    if (def.fixed) return;
    const { velocity } = actor;

    const moveX = move?.x ?? 0;
    const moveY = move?.y ?? 0;
    const speed = (def.moveSpeed * speedFactor) / Math.max(1, Math.hypot(moveX, moveY));
    const changeX = moveX * speed - velocity.x;
    const changeY = moveY * speed - velocity.y;
    const change = Math.hypot(changeX, changeY);
    const maxChange = def.acceleration * SECONDS_PER_TICK;
    const applied = change > maxChange ? maxChange / change : 1;
    velocity.x += changeX * applied;
    velocity.y += changeY * applied;
    advance(actor, def, ground);
}

/**
 * Moves one actor forwards by one tick at exactly this speed. Walking goes on from there. `steering`
 * is how quickly moving sideways turns it, in radians per second.
 */
export function dashActor(
    actor: Actor,
    move: Vec2 | undefined,
    { speed, steering = 0 }: { speed: number; steering?: number | undefined },
    def: ActorDef,
    ground: Ground,
): void {
    if (def.fixed) return;
    if (move && (move.x !== 0 || move.y !== 0)) {
        const sideways = Math.sin(Math.atan2(move.y, move.x) - actor.facing);
        const facing = actor.facing + sideways * steering * SECONDS_PER_TICK;
        actor.facing = Math.atan2(Math.sin(facing), Math.cos(facing));
    }
    actor.velocity = { x: Math.cos(actor.facing) * speed, y: Math.sin(actor.facing) * speed };
    advance(actor, def, ground);
}

/** Moves one actor by one tick of being dragged. It stops where the drag ends, without sliding on. */
export function dragActor(
    actor: Actor,
    { velocity, ticksLeft }: NonNullable<Actor['drag']>,
    def: ActorDef,
    ground: Ground,
): void {
    if (ticksLeft > 1) actor.drag = { velocity, ticksLeft: ticksLeft - 1 };
    else delete actor.drag;
    actor.velocity = { ...velocity };
    advance(actor, def, ground);
    if (!actor.drag) actor.velocity = { x: 0, y: 0 };
}

function advance(actor: Actor, def: ActorDef, ground: Ground): void {
    actor.position.x += actor.velocity.x * SECONDS_PER_TICK;
    actor.position.y += actor.velocity.y * SECONDS_PER_TICK;
    ground.confine(actor, def.radius);
}

/** Pushes overlapping actors apart, for those whose definition asks for it. */
export function spreadActors(world: World, content: Content, ground: Ground): void {
    const crowd = world.actors
        .filter(({ kind, health }) => health > 0 && getActorDef(content, kind).spreads)
        .map((actor) => ({ actor, radius: getRadius(content, actor) }));

    for (const [index, a] of crowd.entries()) {
        for (const b of crowd.slice(index + 1)) {
            const x = b.actor.position.x - a.actor.position.x;
            const y = b.actor.position.y - a.actor.position.y;
            const distance = Math.hypot(x, y);
            const overlap = a.radius + b.radius - distance;
            if (overlap <= 0) continue;
            // Actors on exactly the same spot have no direction to part in, so pick one.
            const pushX = (distance > 0 ? x / distance : 1) * (overlap / 2);
            const pushY = (distance > 0 ? y / distance : 0) * (overlap / 2);
            a.actor.position.x -= pushX;
            a.actor.position.y -= pushY;
            b.actor.position.x += pushX;
            b.actor.position.y += pushY;
        }
    }
    for (const { actor, radius } of crowd) ground.confine(actor, radius);
}
