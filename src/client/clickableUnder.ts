import type { Content } from '../sim/content.ts';
import type { Entity } from '../sim/entities.ts';
import { getEntityDef, getTalk, isClickable } from '../sim/entities.ts';
import type { Vec2 } from '../sim/world.ts';
import type { GetScreenBounds, PickArea } from './targetFrame.ts';
import { growBounds } from './targetFrame.ts';

/** How far beside someone the pointer still is on them, in pixels. They are small, and seldom side by side. */
const SLACK = 24;

/** Where the pointer is on each of those that can be clicked and are drawn. */
export const listClickAreas = (
    content: Content,
    entities: readonly Entity[],
    getBounds: GetScreenBounds,
    isInFight = false,
): { entity: Entity; area: PickArea; isPerson: boolean }[] =>
    entities.flatMap((entity) => {
        const bounds = isClickable(content, entity.kind, isInFight) && getBounds(entity.id);
        if (!bounds) return [];
        const isPerson = getTalk(getEntityDef(content, entity.kind)) !== undefined;
        return [{ entity, area: growBounds(bounds, isPerson ? SLACK : 0), isPerson }];
    });

/** What can be clicked and is under the pointer. People go before large things, and of several, the closest. */
export function findClickableUnder(
    content: Content,
    entities: readonly Entity[],
    { x, y }: Vec2,
    getBounds: GetScreenBounds,
    isInFight = false,
): Entity | undefined {
    let found: { entity: Entity; isPerson: boolean; away: number } | undefined;
    for (const { entity, area, isPerson } of listClickAreas(
        content,
        entities,
        getBounds,
        isInFight,
    )) {
        const isInside = x >= area.left && x <= area.right && y >= area.top && y <= area.bottom;
        if (!isInside || (found?.isPerson && !isPerson)) continue;
        // Areas may overlap, so it goes by who is closest.
        const away = Math.hypot(x - area.middle.x, y - area.middle.y);
        if (!found || (isPerson && !found.isPerson) || away < found.away)
            found = { entity, isPerson, away };
    }
    return found?.entity;
}
