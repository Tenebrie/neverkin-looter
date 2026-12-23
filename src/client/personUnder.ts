import type { Content } from '../sim/content.ts';
import type { Entity } from '../sim/entities.ts';
import { getEntityDef, getTalk } from '../sim/entities.ts';
import type { Vec2 } from '../sim/world.ts';
import type { GetScreenBounds, PickArea } from './targetFrame.ts';
import { growBounds } from './targetFrame.ts';

/** How far beside someone the pointer still is on them, in pixels. They are small, and seldom side by side. */
const SLACK = 24;

/** Where the pointer is on each of those who can be talked to and are drawn. */
export const listPersonAreas = (
    content: Content,
    entities: readonly Entity[],
    getBounds: GetScreenBounds,
): { entity: Entity; area: PickArea }[] =>
    entities.flatMap((entity) => {
        const bounds = getTalk(getEntityDef(content, entity.kind)) && getBounds(entity.id);
        return bounds ? [{ entity, area: growBounds(bounds, SLACK) }] : [];
    });

/** Who can be talked to and is under the pointer. Of several, the closest. */
export function findPersonUnder(
    content: Content,
    entities: readonly Entity[],
    { x, y }: Vec2,
    getBounds: GetScreenBounds,
): Entity | undefined {
    let found: { entity: Entity; away: number } | undefined;
    for (const { entity, area } of listPersonAreas(content, entities, getBounds)) {
        const isInside = x >= area.left && x <= area.right && y >= area.top && y <= area.bottom;
        // Areas may overlap, so it goes by who is closest.
        const away = Math.hypot(x - area.middle.x, y - area.middle.y);
        if (isInside && away < (found?.away ?? Infinity)) found = { entity, away };
    }
    return found?.entity;
}
