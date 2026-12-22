import type { Deck, Placement, RoomDef } from '../sim/api.ts';
import { turnBy } from '../sim/api.ts';

/**
 * Something on a deck: how far to the east and south of the deck's middle, as if the deck wasn't
 * turned, and how far it is turned itself, in degrees. Counterclockwise as seen from above, so at 90,
 * what faced south faces east.
 */
export type Spot<Kind extends string> = readonly [kind: Kind, x: number, y: number, turn?: number];

/** A deck, once, with everything that stands on it. It takes all of that along when it is moved. */
export interface DeckPlan<Prop extends string, Entity extends string, Actor extends string> {
    /** Its middle in the world. */
    at: readonly [x: number, y: number];
    /** From west to east and from north to south, before it is turned. */
    size: readonly [width: number, depth: number];
    /** In degrees, as in `Spot`. */
    turn?: number;
    props?: readonly Spot<Prop>[];
    entities?: readonly Spot<Entity>[];
    /** At a turn of 0 they face south, as everything does. */
    actors?: readonly Spot<Actor>[];
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Where everything on these decks is in the world. */
export function layDecks<Prop extends string, Entity extends string, Actor extends string>(
    plans: readonly DeckPlan<Prop, Entity, Actor>[],
) {
    const place = (pick: (plan: (typeof plans)[number]) => readonly Spot<string>[] | undefined) =>
        plans.flatMap((plan) => {
            const [middleX, middleY] = plan.at;
            const deckTurn = toRadians(plan.turn ?? 0);
            return (pick(plan) ?? []).map(([kind, x, y, turn = 0]): Placement => {
                const from = turnBy({ x, y }, deckTurn);
                return {
                    kind,
                    position: { x: middleX + from.x, y: middleY + from.y },
                    turn: deckTurn + toRadians(turn),
                };
            });
        });
    return {
        decks: plans.map(({ at: [x, y], size: [width, depth], turn = 0 }): Deck => ({
            ...{ position: { x, y }, width, depth, turn: toRadians(turn) },
        })),
        props: place(({ props }) => props),
        entities: place(({ entities }) => entities),
        actors: place(({ actors }) => actors),
    } satisfies Partial<RoomDef>;
}

/** Pieces of floor, each `size` metres square, side by side over a whole deck. */
export function coverWith<Kind extends string>(
    kind: Kind,
    size: number,
    [width, depth]: readonly [width: number, depth: number],
): Spot<Kind>[] {
    // Where they don't fit exactly, they overlap a little, rather than reach past the edge.
    const spread = (length: number) => {
        const count = Math.max(1, Math.ceil(length / size));
        const step = count > 1 ? (length - size) / (count - 1) : 0;
        return Array.from({ length: count }, (_, index) => (index - (count - 1) / 2) * step);
    };
    return spread(depth).flatMap((y) => spread(width).map((x) => [kind, x, y] as const));
}
