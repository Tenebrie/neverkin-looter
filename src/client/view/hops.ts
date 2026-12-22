import { toTicks } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getBuffDef } from '../../sim/content.ts';
import type { Actor } from '../../sim/world.ts';

/** One hop, and how high the usual ones and every fourth one are. */
const BEAT_SECONDS = 0.4;
const HOP = { small: 0.28, large: 0.95 };

/** How high above the ground someone is who hops to the beat, which is the same for everyone. */
export function getHop(content: Content, { buffs }: Actor, time: number): number {
    if (!Object.keys(buffs).some((buff) => getBuffDef(content, buff).vfx?.hops)) return 0;
    const beats = time / toTicks(BEAT_SECONDS);
    const height = Math.floor(beats) % 4 === 3 ? HOP.large : HOP.small;
    return Math.sin((beats % 1) * Math.PI) * height;
}
