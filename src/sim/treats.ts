import { getMaxHealth, getMoveFactor, getRadius } from './actorStats.ts';
import type { Combat } from './combat.ts';
import { TICK_RATE, toTicks } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef, isPlayer } from './content.ts';
import type { Entity } from './entities.ts';
import { removeEntities, spawnEntity } from './entities.ts';
import type { SimEvent } from './events.ts';
import type { Ground } from './ground.ts';
import { countHealing } from './healing.ts';
import type { BuffName } from './names.ts';
import type { Actor, ActorInput, Vec2, World } from './world.ts';

// Something that lies on the ground for whoever gets to it first, on any side. Players walk over it. Those who decide
// for themselves are drawn to it if they want it, one at a time, and forget the fight until they are there.

/** Who could want a treat. */
export interface Taker {
    readonly kind: string;
    /** The part of their health that is left, from 0 to 1. */
    readonly healthLeft: number;
    /** Someone with a name of their own, such as a boss. */
    readonly isTitled: boolean;
}

/** What a treat can do for whoever takes it. */
export interface TreatContext {
    readonly taker: Readonly<Actor>;
    /** Gives them back this share of all the health that they can have. */
    heal(share: number): void;
    give(buff: BuffName, stacks?: number): void;
}

export interface TreatDef {
    /** How long it lies there, in seconds. */
    readonly seconds: number;
    /** Whom of those who decide for themselves it draws. Nobody else of them takes it. Players always do. */
    draws(taker: Taker): boolean;
    take(ctx: TreatContext): void;
}

/** Nobody goes further than this for one. */
const DRAWN_WITHIN = 14;

const between = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

interface Lying {
    entity: Entity;
    treat: TreatDef;
}

/** What lies in a world, by its entities, which are replaced whenever there is something new. */
const lying = new WeakMap<readonly Entity[], Lying[]>();

function listTreats(content: Content, { plainEntities }: Pick<World, 'plainEntities'>): Lying[] {
    let found = lying.get(plainEntities);
    if (!found) {
        found = plainEntities.flatMap((entity) => {
            const treat = content.entities?.[entity.kind]?.treat;
            return treat ? [{ entity, treat }] : [];
        });
        lying.set(plainEntities, found);
    }
    return found;
}

/** Whether someone who decides for themselves would take it. */
function isDrawn(content: Content, actor: Actor, { entity, treat }: Lying): boolean {
    if (actor.asleep || actor.health <= 0 || isPlayer(content, actor)) return false;
    const { title, fixed } = getActorDef(content, actor);
    if (fixed || between(actor.position, entity.position) > DRAWN_WITHIN) return false;
    const healthLeft = actor.health / getMaxHealth(content, actor);
    return treat.draws({ kind: actor.kind, healthLeft, isTitled: title !== undefined });
}

/** The way to a treat for the one who is closest to it of all who want it, or undefined for everyone else. */
export function seekTreat(
    world: World,
    content: Content,
    actor: Actor,
    ground: Ground,
): ActorInput | undefined {
    for (const one of listTreats(content, world)) {
        if (!isDrawn(content, actor, one)) continue;
        const { position } = one.entity;
        const own = between(actor.position, position);
        const isBeaten = world.actors.some((other) => {
            if (other === actor) return false;
            const distance = between(other.position, position);
            const isCloser = distance < own || (distance === own && other.id < actor.id);
            return isCloser && isDrawn(content, other, one);
        });
        if (isBeaten || getMoveFactor(content, actor, 'heard') <= 0) continue;
        const route = ground.route(actor.position, position, getRadius(content, actor));
        if (!route) continue;
        const { x, y } = actor.position;
        const { direction } = route;
        return { move: direction, aim: { x: x + direction.x * 5, y: y + direction.y * 5 } };
    }
    return undefined;
}

/** Lays treats down, and gives each to the first who gets there. Only the server decides about that. */
export function createTreats(
    content: Content,
    world: World,
    combat: Pick<Combat, 'heal'>,
    give: (target: Actor, buff: BuffName, source: number, stacks?: number) => void,
    emit: (event: SimEvent) => void,
    findSpot: Ground['findSpot'],
) {
    /** Who laid each one, by its id, and how long it still lies there. */
    const known = new Map<number, { by?: number; ticksLeft: number }>();

    const isTouching = (actor: Actor, { entity }: Lying) => {
        const reach = content.entities?.[entity.kind]?.reach ?? 0;
        return (
            actor.health > 0 &&
            // Their mount gets it, or nobody while they are carried.
            actor.ridesOn === undefined &&
            actor.carriedBy === undefined &&
            between(actor.position, entity.position) <= reach + getRadius(content, actor)
        );
    };

    /** Players come before everyone else who gets there in the same tick, and then whoever is closest. */
    const findTaker = (one: Lying): Actor | undefined => {
        const rank = (actor: Actor) => (isPlayer(content, actor) ? 0 : 1);
        const far = ({ position }: Actor) => between(position, one.entity.position);
        return world.actors
            .filter(
                (actor) =>
                    isTouching(actor, one) &&
                    (isPlayer(content, actor) || isDrawn(content, actor, one)),
            )
            .sort((a, b) => rank(a) - rank(b) || far(a) - far(b) || a.id - b.id)[0];
    };

    const hand = ({ treat, entity }: Lying, taker: Actor) => {
        const { kind, position } = entity;
        emit({ type: 'use', actor: taker.id, kind, position: { ...position } });
        treat.take({
            taker,
            heal(share) {
                const before = taker.health;
                const amount = getMaxHealth(content, taker) * share;
                combat.heal(taker, countHealing(content, taker, amount));
                emit({
                    ...{ type: 'heal', source: taker.id, target: taker.id, damageType: 'life' },
                    amount: taker.health - before,
                });
            },
            give: (buff, stacks) => give(taker, buff, taker.id, stacks),
        });
    };

    return {
        /** Puts one down for someone, in place of the last one of theirs that still lies there. */
        lay(by: Actor, kind: string, position: Vec2): void {
            const def = content.entities?.[kind];
            if (!def?.treat) throw new Error(`Nobody can take this: ${kind}`);
            removeEntities(
                world,
                (entity) => entity.kind === kind && known.get(entity.id)?.by === by.id,
            );
            const spot = findSpot(position, def.reach ?? 0);
            const { id } = spawnEntity(world, { kind, position: spot });
            known.set(id, { by: by.id, ticksLeft: toTicks(def.treat.seconds) });
        },

        /** Call every tick, once everyone has moved. */
        update(): void {
            const all = listTreats(content, world);
            if (all.length === 0) {
                known.clear();
                return;
            }
            const gone = new Set<number>();
            for (const one of all) {
                const { id } = one.entity;
                // One that was here before this code was gets all of its time again.
                const state = known.get(id) ?? { ticksLeft: one.treat.seconds * TICK_RATE };
                state.ticksLeft--;
                known.set(id, state);
                const taker = findTaker(one);
                if (taker || state.ticksLeft <= 0) gone.add(id);
                if (taker) hand(one, taker);
            }
            if (gone.size > 0) removeEntities(world, ({ id }) => gone.has(id));
            for (const id of known.keys())
                if (gone.has(id) || !all.some(({ entity }) => entity.id === id)) known.delete(id);
        },
    };
}
