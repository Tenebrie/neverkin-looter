import type { Attack } from './combat.ts';
import type { BuffName } from './names.ts';
import type { Attempt } from './attempt.ts';
import { getMaxHealth } from './actorStats.ts';
import { giveBuff } from './buffs.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import { turnActor } from './movement.ts';
import type { Actor, World } from './world.ts';

/** How far away actors notice what happens to their friends. About as far as players can see. */
const FRIEND_DISTANCE = 20;

/** What the hooks in an actor's definition can see and do. */
export interface ActorContext<Memory extends object = object> {
    readonly self: Readonly<Actor>;
    /** The part of its health that is left, from 0 to 1. */
    readonly healthLeft: number;
    /** Seconds of game time. Only meaningful compared with other times. */
    readonly now: number;
    /** Starts out as `ActorDef.memory`, and is kept for as long as the actor exists. */
    readonly memory: Memory;
    /** Shows a text above its head to everyone, until it is changed. Undefined removes it. */
    readonly setLabel: (text: string | undefined) => void;
    /** Gives it a buff, or more stacks of one. It counts as given by itself, unless told by whom. */
    readonly give: (buff: BuffName, stacks?: number, source?: number) => void;
    /**
     * Turns towards the nearest living enemy, if one is this close, at this many radians per second.
     */
    readonly watchEnemy: (within: number, speed: number) => void;
    /** Everyone there is, itself among them. */
    readonly everyone: readonly Readonly<Actor>[];
}

/** A hit that an actor took. */
export interface TakenHit {
    /** See `Attack.cause`. */
    cause?: Attack['cause'];
    amount: number;
    /** The id of whoever did it. */
    source: number;
}

/** Runs the code in actor definitions that reacts to what happens to them. */
export function createActorHooks(content: Content, world: World, attempt: Attempt) {
    const contextOf = (self: Actor): ActorContext => ({
        self,
        everyone: world.actors,
        healthLeft: self.health / getMaxHealth(content, self),
        now: world.tick / TICK_RATE,
        memory: (self.memory ??= { ...getActorDef(content, self).memory }),
        setLabel(text) {
            if (text === undefined) delete self.label;
            else self.label = text;
        },
        watchEnemy(within, speed) {
            const { team } = getActorDef(content, self);
            const { x, y } = self.position;
            let nearest: Actor | undefined;
            let closest = within;
            for (const other of world.actors) {
                if (other.health <= 0 || getActorDef(content, other).team === team) continue;
                const distance = Math.hypot(other.position.x - x, other.position.y - y);
                if (distance > closest || (nearest && distance === closest)) continue;
                [nearest, closest] = [other, distance];
            }
            if (nearest) turnActor(self, nearest.position, speed);
        },
        give: (buff, stacks, source = self.id) => giveBuff(content, self, buff, source, { stacks }),
    });
    return {
        hurt(actor: Actor, hit: TakenHit): void {
            const def = getActorDef(content, actor);
            attempt(() => def.onHurt?.(contextOf(actor), hit));
            for (const friend of world.actors) {
                const friendDef = getActorDef(content, friend);
                if (!friendDef.onFriendHurt || friendDef.team !== def.team) continue;
                if (friend === actor || friend.health <= 0) continue;
                const [x, y] = [
                    friend.position.x - actor.position.x,
                    friend.position.y - actor.position.y,
                ];
                if (Math.hypot(x, y) <= FRIEND_DISTANCE)
                    attempt(() => friendDef.onFriendHurt?.(contextOf(friend), hit));
            }
        },
        strike(hit: TakenHit): void {
            const actor = world.actors.find(({ id }) => id === hit.source);
            if (!actor || actor.health <= 0) return;
            const def = getActorDef(content, actor);
            attempt(() => def.onStrike?.(contextOf(actor), hit));
        },
        update(actor: Actor): void {
            const def = getActorDef(content, actor);
            attempt(() => def.update?.(contextOf(actor)));
        },
    };
}
