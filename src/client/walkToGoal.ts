import { TICK_RATE } from '../sim/config.ts';
import type { Entity } from '../sim/entities.ts';
import type { Ground } from '../sim/ground.ts';
import type { ItemDrop } from '../sim/loot.ts';
import { PICK_UP_REACH } from '../sim/loot.ts';
import { RIDE_REACH } from '../sim/riding.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { getTownWays } from './townWays.ts';

/** How long the player may make no headway before giving up, such as against a wall. */
const STUCK_TICKS = TICK_RATE;
/** Stopped this long close enough, such as against a counter, the player has arrived. */
const STALLED_TICKS = Math.round(TICK_RATE / 10);

/** Where to walk. Both distances are within reach by enough for a correction from the server. */
export interface Destination {
    position: Vec2;
    /** How close the player walks. */
    arrival: number;
    /** How close is enough if something is in the way. */
    stalledReach: number;
}

/** Only as close as needed to pick it up. */
export const getDropDestination = ({ position }: ItemDrop): Destination => ({
    ...{ position, arrival: PICK_UP_REACH - 1, stalledReach: PICK_UP_REACH - 1 },
});

/** Only as close as needed to use it, rather than into someone's face. */
export const getEntityDestination = ({ position }: Entity, reach: number): Destination => ({
    ...{ position, arrival: reach - 0.5, stalledReach: reach - 0.5 },
});

/** Close enough to hop on. Whoever carries them may be on the move. */
export const getMountDestination = ({ position }: Actor): Destination => ({
    ...{ position, arrival: RIDE_REACH / 2, stalledReach: RIDE_REACH - 0.5 },
});

/** Further than any way through town, in metres. */
const NO_WAY = 1000;

/** A dungeon knows its own ways, around everything in it. */
function findRoute(
    ground: Ground,
    from: Vec2,
    { position, stalledReach }: Destination,
    radius: number,
) {
    const route = ground.route(from, position, radius);
    // Nobody walks between the town and a rift, and a deck too far away has no way either.
    if (!route || !ground.isTown(from)) return route;
    // In a gap too tight for a way, one squeezes straight on until there is one. That is worse than any.
    return (
        getTownWays(ground, radius).find(from, { position, reach: stalledReach }) ?? {
            ...route,
            distance: route.distance + NO_WAY,
        }
    );
}

/** What to do this tick, while walking somewhere. */
export type WalkStep<Goal> =
    { type: 'walk'; move: Vec2 } | { type: 'arrive'; goal: Goal } | { type: 'giveUp' };

export interface WalkToGoal<Goal> {
    /** Starts walking there. The goal is handed back on arrival. */
    start(goal: Goal): void;
    /** Where it is walking, for the debug view. */
    readonly destination: Destination | undefined;
    /** Stops walking, such as when the player moves or attacks. */
    cancel(): void;
    /** Call once per tick. Undefined when not walking anywhere, or when the goal is gone. */
    step(
        player: Pick<Actor, 'position' | 'health'>,
        ground: Ground,
        radius: number,
    ): WalkStep<Goal> | undefined;
}

/**
 * Walks the player to what was clicked, as in other games of the kind. It only decides the input, so
 * prediction and the server see plain walking. `find` says where a goal is by now, if it is still there.
 */
export function createWalkToGoal<Goal>(
    find: (goal: Goal) => Destination | undefined,
): WalkToGoal<Goal> {
    let errand: { goal: Goal; closest: number; shortest: number; stuck: number } | undefined;
    return {
        start(goal) {
            errand = { goal, closest: Infinity, shortest: Infinity, stuck: 0 };
        },
        get destination() {
            return errand && find(errand.goal);
        },
        cancel() {
            errand = undefined;
        },
        step(player, ground, radius) {
            if (!errand) return undefined;
            const destination = find(errand.goal);
            if (!destination || player.health <= 0) {
                errand = undefined;
                return undefined;
            }
            const { position, arrival, stalledReach } = destination;
            const distance = Math.hypot(
                position.x - player.position.x,
                position.y - player.position.y,
            );
            const route = findRoute(ground, player.position, destination, radius);
            // Around a corner or over a gangplank, one gets further away before one gets closer.
            const left = route?.distance ?? Infinity;
            if (distance < errand.closest - 0.01 || left < errand.shortest - 0.01) {
                errand.closest = Math.min(errand.closest, distance);
                errand.shortest = Math.min(errand.shortest, left);
                errand.stuck = 0;
            } else errand.stuck++;
            const isStalled = errand.stuck >= STALLED_TICKS && distance <= stalledReach;
            if (distance <= arrival || isStalled) {
                const { goal } = errand;
                errand = undefined;
                return { type: 'arrive', goal };
            }
            if (!route || errand.stuck > STUCK_TICKS) {
                errand = undefined;
                return { type: 'giveUp' };
            }
            return { type: 'walk', move: route.direction };
        },
    };
}
