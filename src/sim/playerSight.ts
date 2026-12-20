import { TICK_RATE, toTicks } from './config.ts';
import type { Trust } from './trust.ts';
import type { Actor, Vec2, World } from './world.ts';

/** How long positions are remembered. */
const MEMORY_TICKS = toTicks(3);
/** Seeing the world this late is normal, even on a bad connection, and costs no trust. */
const USUAL_TICKS = toTicks(1);
/** About as far as a monster runs in that time, to compare lateness with distance. */
const UNITS_PER_TICK = 5 / TICK_RATE;
/** Nobody moves this far in a tick, so it must have been a teleport. */
const TELEPORT_DISTANCE = 10;

/**
 * Remembers where everyone was. Players see the world slightly late, so what they hit depends on
 * where things were on their screen, not on where they are now.
 */
export function createSight(world: World, trust: Trust) {
    /** One per tick without gaps, the oldest first. */
    const moments: { tick: number; positions: Map<number, Vec2> }[] = [];
    /** Which tick each player is seeing, and how much later than usual that is. */
    const views = new Map<number, { tick: number; extra: number }>();

    return {
        /** Call at the end of every tick. */
        record(): void {
            const positions = new Map(
                world.actors.map(({ id, position }) => [id, { ...position }]),
            );
            moments.push({ tick: world.tick, positions });
            if (moments.length > MEMORY_TICKS) moments.shift();
        },

        /** A player says which tick was on their screen. Only becoming later than before costs trust. */
        see(player: number, claimed: number): void {
            const { extra } = views.get(player) ?? { extra: 0 };
            const oldest = world.tick - USUAL_TICKS - extra;
            let tick = Math.min(claimed, world.tick);
            if (tick < oldest && !trust.spend(player, (oldest - tick) * UNITS_PER_TICK))
                tick = oldest;
            views.set(player, { tick, extra: Math.max(0, world.tick - tick - USUAL_TICKS) });
        },

        /** Where an actor was on a player's screen. For anyone else, that is where it is now. */
        positionOf(actor: Actor, viewer: number): Vec2 {
            const view = views.get(viewer);
            const first = moments[0];
            if (!view || !first || viewer === actor.id) return actor.position;
            const index = Math.max(0, view.tick - first.tick);
            const from = moments[Math.floor(index)]?.positions.get(actor.id);
            const to = moments[Math.ceil(index)]?.positions.get(actor.id);
            if (!from || !to) return to ?? from ?? actor.position;
            const [x, y] = [to.x - from.x, to.y - from.y];
            if (Math.hypot(x, y) > TELEPORT_DISTANCE) return to;
            const amount = index % 1;
            return { x: from.x + x * amount, y: from.y + y * amount };
        },

        forget: (player: number) => views.delete(player),
    };
}
