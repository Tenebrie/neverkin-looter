import { getMaxHealth, getVesselAmount, getVesselSize } from '../sim/actorStats.ts';
import { isLocked } from '../sim/buffs.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef, getBuffDef } from '../sim/content.ts';
import type { Actor } from '../sim/world.ts';

/** How full a buff that fills up is, such as static buildup, and its colour. */
export interface BuffMeter {
    /** From 0 to 1. */
    value: number;
    color: number;
}

/** How bright the meter is of one that only waits, compared with others. */
const WAITING = 0.4;

const dim = (color: number): number =>
    [16, 8, 0].reduce(
        (sum, bits) => sum + (Math.round(((color >> bits) & 255) * WAITING) << bits),
        0,
    );

/**
 * The fullest buff that shows as a meter under the health bar, see `BuffVfx.meter`. One that is locked, as
 * what it leads to lasts, shows only if there is no other, and is dimmer.
 */
export function getBuffMeter(
    content: Content,
    { buffs }: Pick<Actor, 'buffs'>,
): BuffMeter | undefined {
    let fullest: BuffMeter | undefined;
    let waiting: BuffMeter | undefined;
    for (const [name, { stacks }] of Object.entries(buffs)) {
        const { vfx, theme, maxStacks = 1 } = getBuffDef(content, name);
        if (!vfx?.meter || stacks <= 0) continue;
        const value = Math.min(1, stacks / maxStacks);
        const color = theme?.main ?? 0xffffff;
        if (isLocked(content, { buffs }, name)) {
            if (value > (waiting?.value ?? 0)) waiting = { value, color: dim(color) };
        } else if (value > (fullest?.value ?? 0)) fullest = { value, color };
    }
    return fullest ?? waiting;
}

/**
 * How much someone has of what their class spends, such as sap, and its colour. Undefined for those who
 * spend nothing.
 */
export function getResourceMeter(content: Content, actor: Actor): BuffMeter | undefined {
    const { vessel, model } = getActorDef(content, actor);
    const full = getVesselSize(content, actor);
    if (!vessel || !full) return undefined;
    const [only, ...others] = vessel.buffs;
    const theme =
        only !== undefined && others.length === 0 ? getBuffDef(content, only).theme : undefined;
    return {
        value: Math.min(1, getVesselAmount(vessel, actor) / full),
        // A hand of cards has the colours of all of them, so it takes that of its owner.
        color: theme?.main ?? model?.light?.color ?? 0xffffff,
    };
}

/**
 * The part of someone's full health that buffs such as poison lay claim to, see `BuffVfx.claims`. A monster dies
 * once its health falls to it.
 */
export function getClaimedHealth(content: Content, actor: Actor): number {
    if (actor.health <= 0) return 0;
    const claimed = Object.entries(actor.buffs).reduce(
        (sum, [name, { stacks }]) => sum + stacks * (getBuffDef(content, name).vfx?.claims ?? 0),
        0,
    );
    return Math.min(1, claimed / getMaxHealth(content, actor));
}

/** What makes someone special, such as an elite: the names of the buffs that stay, without what others did to them. */
export const listModifiers = (content: Content, { buffs }: Pick<Actor, 'buffs'>): string[] =>
    Object.keys(buffs)
        .map((buff) => getBuffDef(content, buff))
        .filter(({ seconds, breaksOutOf }) => seconds === undefined && !breaksOutOf)
        .flatMap(({ name }) => name ?? []);
