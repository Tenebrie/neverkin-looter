import type { Content } from '../sim/content.ts';
import { getBuffDef } from '../sim/content.ts';
import type { Actor } from '../sim/world.ts';

/** How full a buff that fills up is, such as static buildup, and its colour. */
export interface BuffMeter {
    /** From 0 to 1. */
    value: number;
    color: number;
}

/** The fullest buff that shows as a meter under the health bar, see `BuffVfx.meter`. */
export function getBuffMeter(
    content: Content,
    { buffs }: Pick<Actor, 'buffs'>,
): BuffMeter | undefined {
    let fullest: BuffMeter | undefined;
    for (const [name, { stacks }] of Object.entries(buffs)) {
        const { vfx, theme, maxStacks = 1 } = getBuffDef(content, name);
        if (!vfx?.meter || stacks <= 0) continue;
        const value = Math.min(1, stacks / maxStacks);
        if (value > (fullest?.value ?? 0)) fullest = { value, color: theme?.main ?? 0xffffff };
    }
    return fullest;
}
