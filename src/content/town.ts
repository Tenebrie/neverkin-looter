import type { RoomDef } from '../sim/api.ts';
import type { actors } from './allActors.ts';
import type { entities } from './allEntities.ts';
import type { props } from './allProps.ts';
import type { DeckPlan } from './deckLayout.ts';
import { layDecks } from './deckLayout.ts';

// Slackwater Row: decks in the sea, as mapped in `docs/slackwaterRow.md`. North is up, which is towards
// -y. Everything is placed from the middle of its deck, and turns with it, see `deckLayout.ts`.

type Plan = DeckPlan<keyof typeof props, keyof typeof entities, keyof typeof actors>;

/** From (0, -3), so players start on the mark, 3 to the south of its middle, which stays empty. */
const square: Plan = {
    at: [0, -3],
    size: [12, 18],
    entities: [['riftstone', 0, -5]],
    props: [
        ['squareDeck', 0, 0],
        // Next to the conduit, where its wares come from.
        ['curioStall', -4.3, -7.6, 6],
        ['luggageOffice', -3.9, -1.8, 3],
        ['lampPost', -5.3, 3.4],
        ['lampPost', 5.2, 7.6, 180],
        ['lowRail', -3.6, 8.75],
        ['bollard', -5.2, 6.4, 180],
        ['coiledRope', 4.4, 6.2],
    ],
};

/** The terrace takes up the lanes, whatever is painted on them. */
const ferry: Plan = {
    at: [-14.5, -4],
    size: [13, 12],
    turn: -2,
    props: [
        ['ferryDeck', 0, 0],
        ['innsmouth', -0.6, -3.3],
        ['terraceLights', -0.6, 1.3],
        ['mastFoot', -5.3, 1.3],
        ['mastFoot', 4.1, 1.3],
        ['barrelLantern', -5.6, 0.2],
        ['menuBoard', 4.7, 0, -8],
        ['drumTable', -3.6, 3.2],
        ['bucketStool', -4.8, 3.5],
        ['woodStool', -2.6, 4, 20],
        ['carBench', 0.9, 2.7, -6],
        ['hatchTable', 1.1, 4.2, 4],
        ['bucketStool', 2.6, 4.6],
        ['barrelLantern', -1.2, 5.4],
    ],
};

const yard: Plan = {
    at: [13.8, -4],
    size: [12, 12],
    turn: 2,
    actors: [['targetDummy', -4.16, -1.15, -64]],
    props: [
        ['yardDeck', 0, 0],
        ['workshop', 1.8, -3.5],
        ['workshopBack', 1.8, -5.5],
        ['workshopSide', -2, -3.4],
        ['workshopSide', 5.6, -3.4],
        ['workshopBench', 1.05, -3.2],
        ['workshopTools', 4.3, -3.6],
        ['lampPost', 5.3, 1.2],
        ['barrel', -5.2, 4.8],
        ['tyreFenders', -3.4, 6.15],
    ],
};

const market: Plan = {
    at: [14.5, 7.5],
    size: [12, 8],
    turn: -4,
    props: [
        ['marketDeck', 0, 0],
        // Further apart where the way from the yard comes in.
        ['marketStallFood', -4.5, -1.7, 3],
        ['marketStallParts', 0.4, -1.7, -2],
        ['marketStallGreens', 4.1, -1.6],
        ['lampPost', -5.3, 2.6],
        ['lowRail', -2, 3.75],
    ],
};

/** Three cabins around a fire. The north-east corner stays free for the gangways. */
const home: Plan = {
    at: [-14, 8],
    size: [12, 9],
    turn: 4,
    entities: [['hugStatue', 3.8, 2.5]],
    props: [
        ['homeDeck', 0, 0],
        ['containerHome', -4.1, -2.95],
        ['doorsHome', -0.3, -2.95],
        ['deckhouse', -4.3, 1.1, 90],
        ['rainBarrel', -2.2, -1.2],
        ['bucketPlants', 2, -1.3],
        ['bench', 0.3, 0],
        ['fireBarrel', 0.2, 1.7],
        ['toyBoat', -1.6, 2.6],
        ['washingLine', -2.6, 3.9],
    ],
};

/** Across the water from west to east. With a turn of 90, from north to south. */
const gangway = (kind: 'plankGangway' | 'steelGangway', x: number, y: number, turn = 0): Plan => ({
    at: [x, y],
    // Longer than it looks, so that it reaches well onto both decks.
    size: [4.4, 1.6],
    turn,
    props: [[kind, 0, 0]],
});

const gangways = [
    gangway('steelGangway', -7, -1.6),
    gangway('plankGangway', 6.9, -2),
    gangway('plankGangway', -7, 4.9, 3),
    gangway('steelGangway', 7.3, 4.6, -3),
    gangway('plankGangway', -10, 2.7, 90),
    gangway('plankGangway', 12.4, 2.75, 90),
];

/** The free end of the tailor's barge, which lies along the south of the square. */
const tailor: Plan = {
    at: [4, 6.7],
    size: [2.2, 3.4],
    props: [['tailorBarge', -4, 0.8]],
};

/** What floats around the decks, where nobody walks, by where it is in the world. */
const water: Pick<Plan, 'at' | 'props'> = {
    at: [0, 0],
    props: [
        ['mooringRopes', -7, -7],
        ['mooringRopes', 6.9, -7],
        ['neighbourBarge', -16.2, -14.8],
        ['leaningMast', -1.5, -16],
        ['sunkenWreck', 8, -17.5],
        ['neighbourHouseboat', 19.6, -15],
        ['neighbourHouseboat', -27, 9.7],
        ['lightBuoy', -23.6, 1.6],
        ['rowingBoat', 21.6, 1.6, 78],
        ['floatingCrate', 7, 9.2],
        ['bloomPatch', -6.6, 10.4],
        ['bloomPatch', 22.6, -8],
        ['bloomFringe', -15, 13.2, 4],
        ['bloomFringe', 13, 12.1, -4],
    ],
};

export const town = {
    // Everything one can walk on has to be within this.
    width: 46,
    height: 30,
    ...layDecks([square, ferry, yard, market, home, tailor, ...gangways], water),
} satisfies RoomDef;
