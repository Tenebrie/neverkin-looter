import { TICK_RATE } from '../sim/config.ts';
import type { Ground } from '../sim/ground.ts';
import type { ItemDrop } from '../sim/loot.ts';
import { PICK_UP_REACH } from '../sim/loot.ts';
import type { Actor, Vec2 } from '../sim/world.ts';

/**
 * How close to an item the player walks before picking it up. Well within reach, so that a
 * correction from the server never leaves it just out of reach.
 */
const ARRIVAL = 1;
/** How long the player may make no headway before giving up, such as against a wall. */
const STUCK_TICKS = TICK_RATE;
/**
 * Stopped this long within `STALLED_REACH`, such as against what an item lies behind, the player
 * picks it up from there.
 */
const STALLED_TICKS = Math.round(TICK_RATE / 10);
/** Within reach, by enough that a correction from the server never leaves it just out of reach. */
const STALLED_REACH = PICK_UP_REACH - 1;

/** What to do this tick, while walking to an item. */
export type DropWalkStep =
    | { type: 'walk'; move: Vec2 }
    | { type: 'arrive'; drop: number; toHand: boolean }
    | { type: 'giveUp' };

export interface WalkToDrop {
    /** Starts walking to an item, to pick it up there. `toHand` is passed on when it arrives. */
    start(drop: number, toHand: boolean): void;
    /** Stops walking, such as when the player moves or attacks. */
    cancel(): void;
    /** Call once per tick. Undefined when not walking anywhere, or when the item is gone. */
    step(
        player: Pick<Actor, 'position' | 'health'>,
        drops: readonly ItemDrop[],
        ground: Ground,
        radius: number,
    ): DropWalkStep | undefined;
}

/**
 * Walks the player to an item that was clicked, as in other games of the kind. It only decides the
 * input, so prediction and the server see plain walking and a pickup.
 */
export function createWalkToDrop(): WalkToDrop {
    let errand:
        | { drop: number; toHand: boolean; closest: number; shortest: number; stuck: number }
        | undefined;
    return {
        start(drop, toHand) {
            errand = { drop, toHand, closest: Infinity, shortest: Infinity, stuck: 0 };
        },
        cancel() {
            errand = undefined;
        },
        step(player, drops, ground, radius) {
            if (!errand) return undefined;
            const drop = drops.find(({ id }) => id === errand?.drop);
            if (!drop || player.health <= 0) {
                errand = undefined;
                return undefined;
            }
            const { x, y } = drop.position;
            const distance = Math.hypot(x - player.position.x, y - player.position.y);
            const route = ground.route(player.position, drop.position, radius);
            // Around a corner or over a gangplank, one gets further away before one gets closer.
            const left = route?.distance ?? Infinity;
            if (distance < errand.closest - 0.01 || left < errand.shortest - 0.01) {
                errand.closest = Math.min(errand.closest, distance);
                errand.shortest = Math.min(errand.shortest, left);
                errand.stuck = 0;
            } else errand.stuck++;
            const isStalled = errand.stuck >= STALLED_TICKS && distance <= STALLED_REACH;
            if (distance <= ARRIVAL || isStalled) {
                const { toHand } = errand;
                errand = undefined;
                return { type: 'arrive', drop: drop.id, toHand };
            }
            if (!route || errand.stuck > STUCK_TICKS) {
                errand = undefined;
                return { type: 'giveUp' };
            }
            return { type: 'walk', move: route.direction };
        },
    };
}
