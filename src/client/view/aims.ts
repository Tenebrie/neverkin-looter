import { getRadius } from '../../sim/actorStats.ts';
import type { AreaShape } from '../../sim/area.ts';
import { touches } from '../../sim/area.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef } from '../../sim/content.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';
import type { Aim } from '../render/renderer.ts';
import type { ActorsById } from './actorsById.ts';

/**
 * Whom an attack meets first of all enemies that its area touches, so that arms, blades and whatever flies go where
 * the body is. Only for the eye. Undefined if there is nobody.
 */
export function findAim(
    content: Content,
    actors: ActorsById,
    user: Pick<Actor, 'id' | 'kind' | 'buffs'>,
    from: { position: Vec2; facing: number },
    area: AreaShape,
): Aim | undefined {
    const { team } = getActorDef(content, user);
    let aim: Aim | undefined;
    for (const actor of actors.values()) {
        if (actor.health <= 0 || getActorDef(content, actor).team === team) continue;
        const { x, y } = actor.position;
        const away = Math.hypot(x - from.position.x, y - from.position.y);
        if (aim && away >= aim.away) continue;
        if (touches({ ...area, ...from }, actor.position, getRadius(content, actor)))
            aim = { at: actor.id, away };
    }
    return aim;
}
