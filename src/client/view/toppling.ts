import type { Area } from '../../sim/area.ts';
import { touches } from '../../sim/area.ts';
import type { Content } from '../../sim/content.ts';
import { getSkillDef } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import type { Rift } from '../../sim/rift.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';
import { TICK_RATE } from '../../sim/config.ts';
import { getRadius } from '../../sim/actorStats.ts';
import { getUsedArea } from '../../sim/skills.ts';
import type { EffectStyle, ToppledView } from '../render/renderer.ts';
import { getCustomEffect } from './customEffects.ts';

/** Whoever is slower than this only leans on it, in metres per second. */
const GENTLE = 0.6;
/** How hard a strike knocks something over, as if by someone who runs into it this fast. */
const STRUCK = 5.5;
/** Faster than this, it would fly off rather than fall. */
const HARDEST = 9;
/** Whoever gets further than this within a frame was put there rather than going, in metres. */
const FURTHEST = 3;
/** How many seconds it takes to fall: by itself, and at least however hard it was pushed. */
const SLOWEST = 0.8;
const SOONEST = 0.42;

/** What is seen of a skill that strikes all of its area. That of any other is only how far it can be aimed. */
const STRIKING: ReadonlySet<EffectStyle> = new Set([
    ...(['slash', 'claw', 'kick', 'shove', 'thrust', 'lunge', 'slam'] as const),
    ...(['needle', 'shot', 'pellets', 'thorn', 'spear'] as const),
]);

/**
 * Knocks over what stands around in the rift and is made for that, see `PropDef.topples`. The simulation doesn't know of
 * it, so it can look slightly different for everyone.
 */
export function createToppling(content: Content) {
    let props: Rift['props'] | undefined;
    let standing = new Map<number, { position: Vec2; radius: number }>();
    let toppled: ToppledView[] = [];
    let lastTime = 0;
    let lastSeen = new Map<number, Vec2>();

    const enter = (next: Rift['props'] | undefined) => {
        props = next;
        toppled = [];
        standing = new Map(
            (next ?? []).flatMap(({ kind, position, scale = 1 }, prop) => {
                const { topples } = content.props?.[kind] ?? {};
                return topples === undefined
                    ? []
                    : [[prop, { position, radius: topples * scale }] as const];
            }),
        );
    };

    /** What ground a skill or an explosion strikes, if it hurts anyone. */
    const findStruck = (event: SimEvent): Area | undefined => {
        if (event.type === 'explosion')
            return {
                ...{ position: event.position, range: event.radius },
                ...(event.slice ?? { facing: 0, arc: Math.PI * 2 }),
            };
        if (event.type !== 'skill') return undefined;
        const { values, vfx } = getSkillDef(content, event.skill);
        if (values?.['damage'] === undefined) return undefined;
        const strikes =
            vfx?.cast === 'custom'
                ? getCustomEffect(content, event.skill).kind === 'strike'
                : vfx?.cast && STRIKING.has(vfx.cast);
        if (!strikes) return undefined;
        const { position, facing } = event;
        return { ...getUsedArea(content, event), position, facing };
    };

    return {
        /** Call once for every frame. `time` is in ticks, as that of the view. Returns all that lies there by now. */
        update(
            rift: Pick<Rift, 'props'> | null,
            actors: readonly Actor[],
            events: readonly SimEvent[],
            time: number,
        ): readonly ToppledView[] {
            // Compared by content if need be, as a new connection brings a new object.
            if (rift?.props !== props && JSON.stringify(rift?.props) !== JSON.stringify(props))
                enter(rift?.props);
            const topple = (prop: number, position: Vec2, from: Vec2, way: Vec2, speed: number) => {
                // Mostly away from them, and a little to where they were going.
                const [x, y] = [position.x - from.x, position.y - from.y];
                const away = Math.hypot(x, y) || 1;
                const heading = Math.atan2(y / away + way.y * 0.7, x / away + way.x * 0.7);
                standing.delete(prop);
                const push = Math.min(HARDEST, speed);
                const lands = Math.max(SOONEST, SLOWEST - push * 0.05);
                toppled = [
                    ...toppled,
                    { prop, position, heading, speed: push, since: time, lands },
                ];
            };
            for (const event of events) {
                const area = findStruck(event);
                if (!area) continue;
                for (const [prop, { position, radius }] of standing)
                    if (touches(area, position, radius))
                        topple(prop, position, area.position, { x: 0, y: 0 }, STRUCK);
            }
            // By where they were, as the server doesn't say how fast others are.
            const seconds = (time - lastTime) / TICK_RATE;
            for (const actor of actors) {
                const { id, position: to } = actor;
                const from = lastSeen.get(id);
                if (!from || seconds <= 0) continue;
                const moved = { x: to.x - from.x, y: to.y - from.y };
                const length = Math.hypot(moved.x, moved.y);
                const speed = length / seconds;
                if (speed < GENTLE || length > FURTHEST) continue;
                const reach = getRadius(content, actor);
                const way = { x: moved.x / length, y: moved.y / length };
                for (const [prop, { position, radius }] of standing) {
                    const [x, y] = [position.x - from.x, position.y - from.y];
                    const along = x * way.x + y * way.y;
                    // Not by someone who is on their way from it.
                    if (along <= 0) continue;
                    // Where they came closest to it, as they may be past it within a frame.
                    const passed = Math.min(length, along);
                    const at = { x: from.x + way.x * passed, y: from.y + way.y * passed };
                    if (Math.hypot(position.x - at.x, position.y - at.y) < reach + radius)
                        topple(prop, position, at, way, speed);
                }
            }
            lastTime = time;
            lastSeen = new Map(actors.map(({ id, position }) => [id, { ...position }]));
            return toppled;
        },
    };
}
