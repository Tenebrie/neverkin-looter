import type { Content } from '../sim/content.ts';
import { controlActor } from '../sim/control.ts';
import type { Ground } from '../sim/ground.ts';
import type { Actor, Vec2 } from '../sim/world.ts';

/** Nobody takes longer to come to rest than any dash or leap does. */
const MOST_TICKS = 120;

/**
 * Where our player comes to rest if they let go of everything now, as nobody stops at once. They still go on for a tick, as
 * what they do in this one may be settled already.
 */
export function findStoppingPlace(content: Content, player: Actor, ground: Ground): Vec2 {
    const one = structuredClone(player);
    const { x, y } = one.velocity;
    const speed = Math.hypot(x, y);
    if (speed === 0) return one.position;
    for (let tick = 0; tick < MOST_TICKS; tick++) {
        const move = tick === 0 ? { x: x / speed, y: y / speed } : { x: 0, y: 0 };
        controlActor(one, { move, aim: { ...one.position } }, content, ground, () => {});
        if (tick > 0 && one.velocity.x === 0 && one.velocity.y === 0) break;
    }
    return one.position;
}
