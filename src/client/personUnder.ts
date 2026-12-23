import type { Content } from '../sim/content.ts';
import type { Entity } from '../sim/entities.ts';
import { getEntityDef, getTalk } from '../sim/entities.ts';
import type { Vec2 } from '../sim/world.ts';
import type { GetScreenBounds } from './targetFrame.ts';

/** How far from someone the pointer may be and still be on them, in pixels. */
const SLACK = 6;

/** Who can be talked to and is under the pointer. Of several, the one in front. */
export function findPersonUnder(
    content: Content,
    entities: readonly Entity[],
    pointer: Vec2,
    getBounds: GetScreenBounds,
): Entity | undefined {
    let found: Entity | undefined;
    for (const entity of entities) {
        if (!getTalk(getEntityDef(content, entity.kind))) continue;
        const bounds = getBounds(entity.id);
        if (!bounds) continue;
        const isInside =
            pointer.x >= bounds.left - SLACK &&
            pointer.x <= bounds.right + SLACK &&
            pointer.y >= bounds.top - SLACK &&
            pointer.y <= bounds.bottom + SLACK;
        // The camera looks north, so whoever is further south is in front.
        if (isInside && (!found || entity.position.y > found.position.y)) found = entity;
    }
    return found;
}
