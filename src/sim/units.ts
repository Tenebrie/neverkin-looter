import type { ActorDef } from './content.ts';
import { getRandomInt } from './dungeon.ts';
import type { Rng } from './rng.ts';
import type { Actor, World } from './world.ts';

// Monsters come in units, each worth about the same: one large one, or a swarm of small ones. What a
// unit is worth is shared by its members.

/** The part of its unit that an actor is: one divided by how many there were. */
export const getUnitShare = ({ unit }: Pick<Actor, 'unit'>): number => 1 / (unit?.size ?? 1);

/** How many of a kind make a unit this time. */
export function rollUnitSize(rng: Rng, { unitSize = 1 }: Pick<ActorDef, 'unitSize'>): number {
    return typeof unitSize === 'number' ? unitSize : getRandomInt(rng, ...unitSize);
}

/**
 * A rank that sets a unit apart from ordinary ones, such as rare. Its name is that of the buff that
 * gives it.
 */
export interface UnitRankDef {
    /** Buffs that such a unit has some of, on every member. */
    modifiers: readonly string[];
    /** How many of them it has. */
    count: number | readonly [least: number, most: number];
    /** Whether a modifier suits a unit of this size. */
    fits: (modifier: string, size: number) => boolean;
    /** A name for its leader. */
    createName?(rng: Rng): string;
}

/** The others of its unit that still live, in the order in which they came. */
const getOthers = ({ actors }: Pick<World, 'actors'>, { id, unit }: Actor): Actor[] =>
    unit
        ? actors.filter(
              (other) => other.unit?.id === unit.id && other.id !== id && other.health > 0,
          )
        : [];

/** Whether nobody else of its unit is left. */
export const isLastOfUnit = (world: Pick<World, 'actors'>, actor: Actor): boolean =>
    getOthers(world, actor).length === 0;

/** Whether it acts for its unit: the first of those that live. */
export const isLeading = (world: Pick<World, 'actors'>, actor: Actor): boolean =>
    getOthers(world, actor).every(({ id }) => id > actor.id);

/** Call when an actor dies. The next one of its unit takes over its name. */
export function passName(world: Pick<World, 'actors'>, actor: Actor): void {
    const { label } = actor;
    if (label === undefined) return;
    const [next] = getOthers(world, actor);
    if (next) next.label = label;
}
