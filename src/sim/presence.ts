import { getRadius } from './actorStats.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { Actor, World } from './world.ts';

/** Notes whether anyone else alive on its side is in its presence, for those who can wear anything. */
export function findGroup(content: Content, world: Pick<World, 'actors'>, actor: Actor): void {
    const { presence } = content;
    if (presence === undefined || !actor.inventory) return;
    const { team } = getActorDef(content, actor);
    const { x, y } = actor.position;
    const isInGroup = world.actors.some(
        (other) =>
            other !== actor &&
            other.health > 0 &&
            getActorDef(content, other).team === team &&
            Math.hypot(other.position.x - x, other.position.y - y) <=
                presence + getRadius(content, other),
    );
    if (isInGroup) actor.inGroup = true;
    else delete actor.inGroup;
}
