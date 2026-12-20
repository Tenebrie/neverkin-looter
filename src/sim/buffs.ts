import type { Combat } from './combat.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { BuffLook } from './looks.ts';
import { hashToFloat } from './rng.ts';
import type { Actor, World } from './world.ts';

/** Something that an actor has for a while, good or bad. */
export interface Buff {
    stacks: number;
    /** `Infinity` if it stays until it is taken away. */
    ticksLeft: number;
    /** The id of whoever gave it. */
    source: number;
}

/** Everything about a kind of buff, in one place. */
export interface BuffDef {
    // What players see. Without a name, it is hidden.
    name?: string;
    description?: string;
    /** An SVG path in a square from 0 to 24. */
    icon?: string;
    look?: BuffLook;

    // The rules.
    /** How long it lasts, starting over when it is given again. Without this, it stays. */
    seconds?: number;
    /** 1 if left out. */
    maxStacks?: number;
    /** Multiplies the move speed of whoever has it. */
    moveFactor?: number;
    /** Health lost per second, for every stack. */
    wear?: number;
    /** Its time has run out. Clients replay this. */
    onEnd?(self: SelfContext): void;
    /** Whoever has it was hit, even if that killed them. */
    onHit?(ctx: BuffContext, hit: { amount: number; source: number }): void;
}

/**
 * Lets an actor change itself in ways that clients replay to predict their own player. So code that
 * gets this must go only by what it offers.
 */
export interface SelfContext {
    stacksOf(buff: string): number;
    give(buff: string, stacks?: number): void;
    /** Takes away everything, unless told how much. */
    take(buff: string, stacks?: number): void;
    /** From 0 to 1. The same for client and server. */
    random(): number;
}

/** What else a buff can do. Runs only on the server. */
export interface BuffContext {
    readonly self: Readonly<Actor>;
    heal(actor: number, amount: number): void;
}

/** Absorbs floating point error. */
const TINY = 1e-6;

export function getBuffDef(content: Content, buff: string): BuffDef {
    const def = content.buffs?.[buff];
    if (!def) throw new Error(`Unknown buff: ${buff}`);
    return def;
}

export function giveBuff(
    content: Content,
    actor: Actor,
    buff: string,
    source: number,
    stacks = 1,
): void {
    const { seconds, maxStacks = 1 } = getBuffDef(content, buff);
    actor.buffs = {
        ...actor.buffs,
        [buff]: {
            stacks: Math.min(maxStacks, (actor.buffs[buff]?.stacks ?? 0) + stacks),
            ticksLeft: seconds === undefined ? Infinity : seconds * TICK_RATE,
            source,
        },
    };
}

export function takeBuff(actor: Actor, buff: string, stacks = Infinity): void {
    const { [buff]: current, ...others } = actor.buffs;
    if (!current) return;
    const left = current.stacks - stacks;
    actor.buffs = left > 0 ? { ...others, [buff]: { ...current, stacks: left } } : others;
}

export const createSelfContext = (content: Content, actor: Actor): SelfContext => ({
    stacksOf: (buff) => actor.buffs[buff]?.stacks ?? 0,
    give: (buff, stacks) => giveBuff(content, actor, buff, actor.id, stacks),
    take: (buff, stacks) => takeBuff(actor, buff, stacks),
    random() {
        actor.luck = (actor.luck + 1) | 0;
        return hashToFloat(actor.luck, actor.id);
    },
});

/** Lets time pass for an actor's buffs, and for what its definition does on its own. */
export function updateBuffs(content: Content, actor: Actor): void {
    const current = Object.entries(actor.buffs);
    if (current.length > 0) {
        const aged = current.map(
            ([name, buff]) => [name, { ...buff, ticksLeft: buff.ticksLeft - 1 }] as const,
        );
        actor.buffs = Object.fromEntries(aged.filter(([, { ticksLeft }]) => ticksLeft > TINY));
        for (const [name, { ticksLeft }] of aged) {
            if (ticksLeft > TINY) continue;
            const def = getBuffDef(content, name);
            if (def.onEnd) def.onEnd(createSelfContext(content, actor));
        }
    }
    const def = getActorDef(content, actor.kind);
    if (def.updateSelf) def.updateSelf(createSelfContext(content, actor));
}

/** How much faster or slower its buffs make an actor. */
export function getBuffedSpeed(content: Content, actor: Actor): number {
    let factor = 1;
    for (const name in actor.buffs) factor *= getBuffDef(content, name).moveFactor ?? 1;
    return factor;
}

/** How often lasting damage is dealt. */
const WEAR_TICKS = TICK_RATE / 4;

/** What buffs do to others, or with the help of others. Only the server decides about that. */
export function createBuffEffects(content: Content, world: World, combat: () => Combat) {
    return {
        hit(actor: Actor, hit: { amount: number; source: number }): void {
            for (const name of Object.keys(actor.buffs)) {
                const def = getBuffDef(content, name);
                if (!def.onHit) continue;
                def.onHit(
                    {
                        self: actor,
                        heal(id, amount) {
                            const target = world.actors.find((other) => other.id === id);
                            if (target) combat().heal(target, amount);
                        },
                    },
                    hit,
                );
            }
        },
        /** Call once per tick. Not everyone loses health on the same one. */
        wear(actor: Actor): void {
            if ((world.tick + actor.id) % WEAR_TICKS !== 0) return;
            for (const [name, { stacks, source }] of Object.entries(actor.buffs)) {
                const { wear = 0 } = getBuffDef(content, name);
                if (wear <= 0) continue;
                combat().wear(actor, (wear * stacks * WEAR_TICKS) / TICK_RATE, source);
            }
        },
    };
}
