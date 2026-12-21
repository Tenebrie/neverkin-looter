import type { Content } from '../sim/content.ts';
import { getBuffDef } from '../sim/content.ts';
import type { Actor } from '../sim/world.ts';

/** How full a buff that fills up is, such as static build-up, and its colour. */
export interface BuffMeter {
    /** From 0 to 1. */
    value: number;
    color: number;
}

/** The first buff that shows as a meter under the health bar, see `BuffVfx.meter`. */
export function getBuffMeter(
    content: Content,
    { buffs }: Pick<Actor, 'buffs'>,
): BuffMeter | undefined {
    for (const [name, { stacks }] of Object.entries(buffs)) {
        const { vfx, theme, maxStacks = 1 } = getBuffDef(content, name);
        if (!vfx?.meter || stacks <= 0) continue;
        return { value: Math.min(1, stacks / maxStacks), color: theme?.main ?? 0xffffff };
    }
    return undefined;
}
