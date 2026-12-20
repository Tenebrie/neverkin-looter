import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { Actor, World } from './world.ts';

/** What the hooks in an actor's definition can see and do. */
export interface ActorContext<Memory extends object = object> {
    readonly self: Readonly<Actor>;
    /** Seconds of game time. Only meaningful compared with other times. */
    readonly now: number;
    /** Starts out as `ActorDef.memory`, and is kept for as long as the actor exists. */
    readonly memory: Memory;
    /** Shows a text above its head to everyone, until it is changed. Undefined removes it. */
    readonly setLabel: (text: string | undefined) => void;
}

/** A hit that an actor took. */
export interface TakenHit {
    amount: number;
    /** The id of whoever did it. */
    source: number;
}

/** Runs the code in actor definitions that reacts to what happens to them. */
export function createActorHooks(content: Content, world: World) {
    const contextOf = (self: Actor): ActorContext => ({
        self,
        now: world.tick / TICK_RATE,
        memory: (self.memory ??= { ...getActorDef(content, self.kind).memory }),
        setLabel(text) {
            if (text === undefined) delete self.label;
            else self.label = text;
        },
    });
    return {
        hurt(actor: Actor, hit: TakenHit): void {
            const def = getActorDef(content, actor.kind);
            if (def.onHurt) def.onHurt(contextOf(actor), hit);
        },
        update(actor: Actor): void {
            const def = getActorDef(content, actor.kind);
            if (def.update) def.update(contextOf(actor));
        },
    };
}
