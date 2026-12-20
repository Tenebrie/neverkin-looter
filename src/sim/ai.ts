import type { Content } from './content.ts';
import { getActorDef, getSkillDef } from './content.ts';
import type { Ground, Route } from './ground.ts';
import { isReady, findOpponents } from './skills.ts';
import type { Actor, ActorInput, World } from './world.ts';

/** Start attacking a little inside full range, so a target stepping back is still hit. */
const COMFORTABLE_RANGE = 0.8;
/** How close a player must come to wake a monster, and how far it then wakes others of its kind. */
const WAKE_DISTANCE = 11;
const PACK_DISTANCE = 5;

const between = (a: Actor, b: Actor) =>
    Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);

/**
 * Finds a way to the nearest opponent it can reach. Uses the first of its skills that is ready and
 * in range, so list short ones before long ones.
 */
export function chase(
    world: World,
    content: Content,
    actor: Actor,
    ground: Ground,
): ActorInput | undefined {
    const { radius, skills } = getActorDef(content, actor.kind);
    const nearest = findOpponents(world, content, actor)
        .map((target) => ({ target, distance: between(actor, target) }))
        .sort((a, b) => a.distance - b.distance);
    let target: Actor | undefined;
    let route: Route | undefined;
    for (const option of nearest) {
        route = ground.route(actor.position, option.target.position, radius);
        if (!route) continue;
        ({ target } = option);
        break;
    }
    if (!target || !route) return undefined;

    const aim = { ...target.position };
    if (route.direct) {
        const targetRadius = getActorDef(content, target.kind).radius;
        const { distance } = route;
        const skill = skills.findIndex(
            (name) =>
                isReady(content, actor, name) &&
                distance <=
                    (getSkillDef(content, name).area.range + targetRadius) * COMFORTABLE_RANGE,
        );
        // Skills that let their user move are used on the way.
        if (skill >= 0) {
            const reach = getSkillDef(content, skills[0] ?? '').area.range + targetRadius;
            const isClose = distance <= reach * COMFORTABLE_RANGE;
            return { move: isClose ? { x: 0, y: 0 } : route.direction, aim, skill };
        }
        return { move: route.direction, aim };
    }
    const { x, y } = actor.position;
    // Look where it is going.
    return {
        move: route.direction,
        aim: { x: x + route.direction.x * 5, y: y + route.direction.y * 5 },
    };
}

/** Wakes monsters that were hurt or have a player nearby, along with the rest of their pack. */
export function wakeMonsters(world: World, content: Content, ground: Ground): void {
    const sleeping = world.actors.filter(({ asleep }) => asleep);
    if (sleeping.length === 0) return;
    const woken = sleeping.filter((actor) => {
        const {
            maxHealth,
            radius,
            wakeDistance = WAKE_DISTANCE,
        } = getActorDef(content, actor.kind);
        if (actor.health < maxHealth) return true;
        return findOpponents(world, content, actor).some((other) => {
            if (between(actor, other) > wakeDistance) return false;
            // Not through walls.
            const route = ground.route(actor.position, other.position, radius);
            return route !== undefined && route.distance <= wakeDistance;
        });
    });
    for (const actor of woken) {
        for (const other of sleeping) {
            if (other.kind === actor.kind && between(actor, other) <= PACK_DISTANCE)
                other.asleep = false;
        }
    }
}
