import { getMaxHealth, getRadius } from './actorStats.ts';
import type { Content, Think } from './content.ts';
import { getActorDef, getSkillDef } from './content.ts';
import type { Ground, Route } from './ground.ts';
import { isReady, findOpponents } from './skills.ts';
import { getStats } from './stats.ts';
import type { Actor, ActorInput, World } from './world.ts';

/** Start attacking a little inside full range, so a target stepping back is still hit. */
const COMFORTABLE_RANGE = 0.8;
/** How close a player must come to wake a monster, and how far it then wakes others. */
const WAKE_DISTANCE = 11;
const PACK_DISTANCE = 5;

const between = (a: Actor, b: Actor) =>
    Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);

/** The nearest opponent that can be reached. */
function findWay(world: World, content: Content, actor: Actor, ground: Ground) {
    const radius = getRadius(content, actor);
    const nearest = findOpponents(world, content, actor)
        .map((target) => ({ target, distance: between(actor, target) }))
        .sort((a, b) => a.distance - b.distance);
    for (const { target } of nearest) {
        const route = ground.route(actor.position, target.position, radius);
        if (route) return { target, route };
    }
    return undefined;
}

/** Walks around a corner, looking where it is going. */
const follow = ({ position: { x, y } }: Actor, { direction }: Route): ActorInput => ({
    move: direction,
    aim: { x: x + direction.x * 5, y: y + direction.y * 5 },
});

/** How far away its first skill, or the one given, should be used from. */
const reachOf = (content: Content, actor: Actor, target: Actor, skill?: string): number => {
    const name = skill ?? getActorDef(content, actor.kind).skills[0] ?? '';
    return (getSkillDef(content, name).area.range + getRadius(content, target)) * COMFORTABLE_RANGE;
};

/** The first of its skills that is ready and in range, or -1. So list short ones before long ones. */
const findSkill = (content: Content, actor: Actor, target: Actor, distance: number): number =>
    getActorDef(content, actor.kind).skills.findIndex(
        (name) =>
            isReady(content, actor, name) && distance <= reachOf(content, actor, target, name),
    );

const STILL = { x: 0, y: 0 };

/** Goes up to the nearest opponent and attacks. */
export const chase: Think = (world, content, actor, ground) => {
    const way = findWay(world, content, actor, ground);
    if (!way) return undefined;
    const { target, route } = way;
    if (!route.direct) return follow(actor, route);
    const aim = { ...target.position };
    const skill = findSkill(content, actor, target, route.distance);
    if (skill < 0) return { move: route.direction, aim };
    // Skills that let their user move are used on the way.
    const isClose = route.distance <= reachOf(content, actor, target);
    return { move: isClose ? STILL : route.direction, aim, skill };
};

/** Attacks from afar, and backs off from anyone closer than this. */
export const keepDistance =
    (least: number): Think =>
    (world, content, actor, ground) => {
        const way = findWay(world, content, actor, ground);
        if (!way) return undefined;
        const { target, route } = way;
        if (!route.direct) return follow(actor, route);
        const { distance, direction } = route;
        const isFar = distance > reachOf(content, actor, target);
        const away = { x: -direction.x, y: -direction.y };
        const move = distance < least ? away : isFar ? direction : STILL;
        const skill = findSkill(content, actor, target, distance);
        return { move, aim: { ...target.position }, ...(skill >= 0 && { skill }) };
    };

/** How far away a friend may be to hide behind. */
const FRIEND_DISTANCE = 14;

/**
 * Stays behind the closest friend of another kind, and uses its first skill when one is in range.
 * Without friends, it only keeps its distance.
 */
export const hideBehindFriends = (gap: number): Think => {
    const flee = keepDistance(FRIEND_DISTANCE);
    return (world, content, actor, ground) => {
        const { team, skills } = getActorDef(content, actor.kind);
        let friend: Actor | undefined;
        for (const other of world.actors) {
            if (other.kind === actor.kind || other.asleep || other.health <= 0) continue;
            if (getActorDef(content, other.kind).team !== team) continue;
            const distance = between(actor, other);
            if (distance < (friend ? between(actor, friend) : FRIEND_DISTANCE)) friend = other;
        }
        if (!friend) {
            const alone = flee(world, content, actor, ground);
            return alone && { move: alone.move, aim: alone.aim };
        }
        const way = findWay(world, content, actor, ground);
        if (!way) return undefined;
        if (!way.route.direct) return follow(actor, way.route);

        const { position } = friend;
        const threat = way.target.position;
        const depth = Math.max(0.01, between(friend, way.target));
        const back = (gap + getRadius(content, friend)) / depth;
        const x = position.x + (position.x - threat.x) * back - actor.position.x;
        const y = position.y + (position.y - threat.y) * back - actor.position.y;
        const distance = Math.hypot(x, y);
        const name = skills[0];
        const canCast =
            name !== undefined &&
            isReady(content, actor, name) &&
            between(actor, friend) <= getSkillDef(content, name).area.range;
        return {
            move: distance > 0.4 ? { x: x / distance, y: y / distance } : STILL,
            aim: { ...position },
            ...(canCast && { skill: 0 }),
        };
    };
};

/** Wakes monsters that were hurt or have a player nearby, along with the rest of their pack. */
export function wakeMonsters(world: World, content: Content, ground: Ground): void {
    const sleeping = world.actors.filter(({ asleep }) => asleep);
    if (sleeping.length === 0) return;
    const woken = sleeping.filter((actor) => {
        const { wakeDistance = WAKE_DISTANCE } = getActorDef(content, actor.kind);
        const radius = getRadius(content, actor);
        if (actor.health < getMaxHealth(content, actor)) return true;
        return findOpponents(world, content, actor).some((other) => {
            if (between(actor, other) > wakeDistance) return false;
            const noticed = wakeDistance * Math.max(0, 1 - getStats(content, other).stealth);
            if (between(actor, other) > noticed) return false;
            // Not through walls.
            const route = ground.route(actor.position, other.position, radius);
            return route !== undefined && route.distance <= noticed;
        });
    });
    for (const actor of woken) {
        for (const other of sleeping) {
            if (between(actor, other) <= PACK_DISTANCE) other.asleep = false;
        }
    }
}
