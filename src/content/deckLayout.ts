import type { Deck, Placement, Prop as PlacedProp, RoomDef, Surface } from '../sim/api.ts';
import { turnBy } from '../sim/api.ts';

/**
 * Something on a deck: how far to the east and south of the deck's middle, as if the deck wasn't
 * turned, and how far it is turned itself, in degrees. Counterclockwise as seen from above, so at 90,
 * what faced south faces east. Its scale is how many times larger it is than its neighbours.
 */
export type Spot<Kind extends string> = readonly [
    kind: Kind,
    x: number,
    y: number,
    turn?: number,
    scale?: number,
];

/** A deck, once, with everything that stands on it. It takes all of that along when it is moved. */
export interface DeckPlan<Prop extends string, Entity extends string, Actor extends string> {
    /** Its middle in the world. */
    at: readonly [x: number, y: number];
    /** From west to east and from north to south, before it is turned. */
    size: readonly [width: number, depth: number];
    /** In degrees, as in `Spot`. */
    turn?: number;
    /** What steps on it sound like. */
    surface: Surface;
    props?: readonly Spot<Prop>[];
    entities?: readonly Spot<Entity>[];
    /** At a turn of 0 they face south, as everything does. */
    actors?: readonly Spot<Actor>[];
}

type Placed = Placement & { turn: number; scale: number };

const withoutScale = ({ kind, position, turn }: Placed): Placement => ({ kind, position, turn });

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * Where everything on these decks is in the world. `around` is what stands on none of them. All of it
 * is made larger by `scale`, except for actors and entities, which only move apart.
 */
export function layDecks<Prop extends string, Entity extends string, Actor extends string>(
    plans: readonly DeckPlan<Prop, Entity, Actor>[],
    around: Pick<DeckPlan<Prop, Entity, Actor>, 'at' | 'turn' | 'props'>,
    scale = 1,
) {
    type Place = Pick<DeckPlan<Prop, Entity, Actor>, 'at' | 'turn'>;
    const placeOn = (
        { at: [middleX, middleY], turn: degrees = 0 }: Place,
        spots: readonly Spot<string>[] = [],
    ) => {
        const deckTurn = toRadians(degrees);
        return spots.map(([kind, x, y, turn = 0, larger = 1]): Placed => {
            const from = turnBy({ x, y }, deckTurn);
            return {
                kind,
                position: { x: (middleX + from.x) * scale, y: (middleY + from.y) * scale },
                turn: deckTurn + toRadians(turn),
                scale: larger * scale,
            };
        });
    };
    const place = (pick: (plan: (typeof plans)[number]) => readonly Spot<string>[] | undefined) =>
        plans.flatMap((plan) => placeOn(plan, pick(plan)));
    const props: readonly PlacedProp[] = [
        ...place((plan) => plan.props),
        ...placeOn(around, around.props),
    ];
    return {
        decks: plans.map(({ at: [x, y], size: [width, depth], turn = 0, surface }): Deck => ({
            surface,
            position: { x: x * scale, y: y * scale },
            ...{ width: width * scale, depth: depth * scale, turn: toRadians(turn) },
        })),
        props,
        entities: place(({ entities }) => entities).map(withoutScale),
        actors: place(({ actors }) => actors).map(withoutScale),
    } satisfies Partial<RoomDef>;
}
