import type { RoomDef } from '../sim/api.ts';
import type { actors } from './allActors.ts';
import type { entities } from './allEntities.ts';
import type { props } from './allProps.ts';
import type { DeckPlan } from './deckLayout.ts';
import { coverWith, layDecks } from './deckLayout.ts';

// Slackwater Row: decks in the sea, as mapped in `docs/slackwaterRow.md`. North is up, which is towards
// -y. Everything is placed from the middle of its deck, and turns with it, see `deckLayout.ts`.

type Plan = DeckPlan<keyof typeof props, keyof typeof entities, keyof typeof actors>;

/** The length of a piece of floor. */
const PIECE = 6;

/** From (0, -3), so players start 3 to the south of its middle, which stays empty. */
const square: Plan = {
    at: [0, -3],
    size: [12, 18],
    entities: [['riftstone', 0, -5]],
    props: [
        ...coverWith('pontoon', PIECE, [12, 18]),
        ['hullEdge', -3, 9.05],
        ['hullEdge', 3, 9.05],
        ['lampPost', -4.6, -6.5],
        ['lampPost', 4.4, 7.6],
        ['bollard', 5.2, 0.8],
        ['bollard', -5.2, 5.6, 180],
        ['coiledRope', -4.6, 7.9],
    ],
};

const ferry: Plan = {
    at: [-14.5, -4],
    size: [13, 12],
    turn: -2,
    props: [
        ...coverWith('plankDeck', PIECE, [13, 12]),
        ['hullEdge', -3.5, 6.05],
        ['hullEdge', 3.5, 6.05],
        ['stringLights', -1, 0],
        ['lampPost', 5.2, 4.6],
        ['bollard', 5.6, -3.2],
        ['clutter', -5.2, 4.6],
    ],
};

const yard: Plan = {
    at: [13.8, -4],
    size: [12, 12],
    turn: 2,
    actors: [['targetDummy', -4.16, -1.15, -64]],
    props: [
        ...coverWith('plankDeck', PIECE, [12, 12]),
        ['hullEdge', -3, 6.05],
        ['hullEdge', 3, 6.05],
        ['lampPost', 4.8, -4.6],
        ['crates', -1.5, -4.6],
        ['barrel', 0.6, -4.9],
        ['barrel', 1.1, -4.2],
        ['coiledRope', 4.8, 4.6],
        ['bollard', -5.4, 4.6, 180],
    ],
};

const market: Plan = {
    at: [14.5, 7.5],
    size: [12, 8],
    turn: -4,
    props: [
        ...coverWith('plankDeck', PIECE, [12, 8]),
        ['hullEdge', -3, 4.05],
        ['hullEdge', 3, 4.05],
        ['lampPost', -4.9, -3.2],
        ['stringLights', 1.4, -1],
        ['crates', 4.2, -2.6],
        ['barrel', 2.6, -3.1],
        ['clutter', 4.6, 2.6],
    ],
};

const home: Plan = {
    at: [-14, 8],
    size: [12, 9],
    turn: 4,
    entities: [['hugStatue', -2.2, 0.4]],
    props: [
        ...coverWith('plankDeck', PIECE, [12, 9]),
        ['hullEdge', -3, 4.55],
        ['hullEdge', 3, 4.55],
        ['washingLine', 3.2, -3.4],
        ['fireBarrel', 1.8, 0.8],
        ['lampPost', -5, -3.4],
        ['clutter', 4.4, 2.8],
        ['bollard', 5.2, 3.6],
    ],
};

/** Across the water from west to east. With a turn of 90, from north to south. */
const gangplank = (x: number, y: number, turn = 0): Plan => ({
    at: [x, y],
    // Longer than it looks, so that it reaches well onto both decks, and a little wider.
    size: [4.4, 1.4],
    turn,
    props: [['gangplank', 0, 0]],
});

const gangplanks = [
    gangplank(-7, -3.5),
    gangplank(6.9, -4),
    gangplank(-7, 4.6),
    gangplank(7.3, 5),
    gangplank(-14.2, 2.8, 90),
    gangplank(14.2, 2.7, 90),
];

export const town = {
    // Everything has to be within this.
    width: 46,
    height: 30,
    ...layDecks([square, ferry, yard, market, home, ...gangplanks]),
} satisfies RoomDef;
