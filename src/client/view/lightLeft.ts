import type { Content } from '../../sim/content.ts';
import { getBuffDef } from '../../sim/content.ts';
import type { Actor } from '../../sim/world.ts';

/** The share of a rift's light that the buffs of whoever is in it leave, from 0 to 1. The darkest counts. */
export function getLightLeft(content: Content, actors: readonly Pick<Actor, 'buffs'>[]): number {
    let left = 1;
    for (const { buffs } of actors)
        for (const buff in buffs) left = Math.min(left, getBuffDef(content, buff).vfx?.dims ?? 1);
    return left;
}
