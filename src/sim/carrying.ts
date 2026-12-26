import { getRadius, isHeavy, isStunned } from './actorStats.ts';
import type { Content } from './content.ts';
import { getActorDef, getSkillDef } from './content.ts';
import type { Ground } from './ground.ts';
import { slide } from './movement.ts';
import { findMount, findRiders } from './riding.ts';
import type { Actor, Vec2, World } from './world.ts';

// Someone who dashes can pick up whoever they run into, and take them along until the dash ends. Those who are
// carried go nowhere by themselves, but do anything else as ever, and a skill that takes its own user somewhere, such
// as a dodge, gets them out. Who carries whom is only in `Actor.carriedBy`. That it ends is worked out from what the
// carrier does, so nobody has to remember to let go.

export const findCarrier = (actors: readonly Actor[], { carriedBy }: Pick<Actor, 'carriedBy'>) =>
    carriedBy === undefined ? undefined : actors.find(({ id }) => id === carriedBy);

/** Whether someone is in the middle of a dash, and awake to it. */
function isDashing(content: Content, actor: Actor | undefined): boolean {
    if (!actor || actor.health <= 0 || !actor.action?.executed) return false;
    const { carries } = getSkillDef(content, actor.action.skill);
    return carries?.by === 'dash' && !isStunned(content, actor);
}

/** Whoever has to be picked up to take someone along: their mount, if they sit on one. */
const findBody = (actors: readonly Actor[], actor: Actor): Actor =>
    findMount(actors, actor) ?? actor;

/** Everyone who is taken along, those who ride on them too. */
export const findPassengers = (actors: readonly Actor[], carrier: Pick<Actor, 'id'>): Actor[] =>
    actors
        .filter(({ carriedBy }) => carriedBy === carrier.id)
        .flatMap((one) => [one, ...findRiders(actors, one)]);

/** Whether someone could be picked up now. Only one body fits, and nobody takes it from someone else. */
export function canPickUp(
    content: Content,
    actors: readonly Actor[],
    carrier: Actor,
    target: Actor,
): boolean {
    const body = findBody(actors, target);
    if (body.health <= 0 || body.carriedBy !== undefined || body === carrier) return false;
    if (getActorDef(content, body).fixed || isHeavy(content, body)) return false;
    return isDashing(content, carrier) && findPassengers(actors, carrier).length === 0;
}

/** Puts someone where their carrier is. Clients do the same with their own player. */
export function followCarrier(actors: readonly Actor[], actor: Actor): void {
    const carrier = findCarrier(actors, actor);
    if (!carrier) return;
    actor.position = { ...carrier.position };
    actor.velocity = { ...carrier.velocity };
    delete actor.drag;
}

export function pickUp(content: Content, world: World, carrier: Actor, target: Actor): void {
    if (!canPickUp(content, world.actors, carrier, target)) return;
    const body = findBody(world.actors, target);
    body.carriedBy = carrier.id;
    followCarrier(world.actors, body);
}

/** They stand where they were carried to. */
export function letGo(actor: Actor): void {
    if (actor.carriedBy === undefined) return;
    delete actor.carriedBy;
    actor.velocity = { x: 0, y: 0 };
}

/** Lets go of someone, who lands this far from there, or in front of the first wall. */
export function putDown(content: Content, actor: Actor, by: Vec2, ground: Ground): void {
    if (actor.carriedBy === undefined) return;
    letGo(actor);
    slide(actor, by, getRadius(content, actor), ground);
}

/** Call every tick, once everyone has moved, before riders follow their mounts. */
export function updateCarried(content: Content, world: World): void {
    for (const actor of world.actors) {
        if (actor.carriedBy === undefined) continue;
        const isTaken =
            actor.health > 0 &&
            actor.ridesOn === undefined &&
            isDashing(content, findCarrier(world.actors, actor));
        if (isTaken) followCarrier(world.actors, actor);
        else letGo(actor);
    }
}
