import type { RoomDef } from '../sim/api.ts';
import type { actors } from './allActors.ts';
import type { entities } from './allEntities.ts';
import type { props } from './allProps.ts';
import type { DeckPlan } from './deckLayout.ts';
import { layDecks } from './deckLayout.ts';

// Slackwater Row: a block of the Barges, as mapped in `docs/slackwaterRow.md`. North is up, which is towards
// -y. Everything is placed from the middle of its deck, and turns with it, see `deckLayout.ts`.

type Plan = DeckPlan<keyof typeof props, keyof typeof entities, keyof typeof actors>;

// The decks were joined for good long ago, so the town is one floor. Its ways are kept free: the middle of
// the square, the strip in front of everything that sells or serves, and the corners where three decks
// meet. `npm run town:paths` measures them.

/** From (0, -3), so players start on the mark, 3 to the south of its middle, which stays empty. */
const square: Plan = {
    at: [0, -3],
    size: [12, 18],
    entities: [['riftstone', 0, -5]],
    props: [
        ['squareDeck', 0, 0],
        ['luggageOffice', -4, -2.9, 3],
        ['lampPost', -5.4, 8.4],
        ['lampPost', 5.4, 8.4, 180],
        ['lowRail', -2.6, 8.75],
        ['coiledRope', 1.2, 8.1],
    ],
};

/** The terrace takes up the lanes, whatever is painted on them. */
const ferry: Plan = {
    at: [-13.1, -4],
    size: [13, 12],
    turn: -1,
    props: [
        ['ferryDeck', 0, 0],
        ['innsmouth', -0.8, -3.3],
        ['barrelLantern', -5.6, 0.2],
        ['menuBoard', 5.1, -0.7, -8],
        // South of the way along the bar.
        ['terraceLights', -1.6, 2.2],
        ['mastFoot', -6.1, 2.2],
        ['mastFoot', 2.9, 2.2],
        ['drumTable', -4.1, 3.7],
        ['bucketStool', -5.3, 4],
        ['woodStool', -3.1, 4.5, 20],
        ['carBench', 0.2, 3.2, -6],
        ['hatchTable', 0.4, 4.7, 4],
        ['bucketStool', 1.8, 5],
        ['barrelLantern', -1.7, 5.4],
    ],
};

const yard: Plan = {
    at: [12.6, -4],
    size: [12, 12],
    turn: 1,
    actors: [['targetDummy', -2.9, -1.2, -64]],
    props: [
        ['yardDeck', 0, 0],
        ['workshop', 1.8, -3.5],
        ['workshopBack', 1.8, -5.5],
        ['workshopSide', -2, -3.4],
        ['workshopSide', 5.6, -3.4],
        ['workshopBench', 1.05, -3.2],
        ['workshopTools', 4.3, -3.6],
        // Where everyone crosses between the workshop and the market.
        ['curioStall', -0.5, 3.2, 4],
        ['lampPost', 5.4, 2.6],
        ['barrel', -5.2, -5.2],
    ],
};

/** The stalls stand side by side, with a way around both ends. */
const market: Plan = {
    at: [12.9, 6.7],
    size: [12, 8],
    turn: -1.5,
    props: [
        ['marketDeck', 0, 0],
        ['marketStallFood', -3, -2.5, 1],
        ['marketStallParts', -0.15, -2.5, -1],
        ['marketStallGreens', 2.7, -2.5],
        ['lampPost', -5.4, 3.4],
        ['lowRail', -1, 3.75],
    ],
};

/** Three cabins around a fire. The north-east corner stays free for the ways in. */
const home: Plan = {
    at: [-12.6, 7.2],
    size: [12, 9],
    turn: 1.5,
    entities: [['hugStatue', 3.8, 2.5]],
    props: [
        ['homeDeck', 0, 0],
        ['containerHome', -4.1, -2.95],
        ['doorsHome', -0.3, -2.95],
        ['deckhouse', -4.3, 1.1, 90],
        ['rainBarrel', -2.2, -1.2],
        ['bucketPlants', 2.4, -3],
        ['bench', -0.5, 0.1],
        ['fireBarrel', -0.6, 1.8],
        ['toyBoat', -2, 3],
        ['washingLine', -2.6, 3.9],
    ],
};

/** Where two decks are joined, from north to south. With a turn of 90, from west to east. */
const seam = (kind: 'longSeam' | 'shortSeam', x: number, y: number, turn = 0): Plan => ({
    at: [x, y],
    // Wider than it looks, so that it reaches well onto both decks.
    size: [3, kind === 'longSeam' ? 11.6 : 4.6],
    turn,
    props: [[kind, 0, 0]],
});

const seams = [
    seam('longSeam', -6.3, -4, -0.5),
    seam('longSeam', 6.3, -4, 0.5),
    seam('shortSeam', -6.3, 4.1, 1),
    seam('shortSeam', 6.4, 4.1, -1),
    seam('longSeam', -12.8, 2.35, 90),
    seam('longSeam', 12.8, 2.35, 90),
];

/** The free end of the tailor's barge, which lies along the south of the square. */
const tailor: Plan = {
    at: [4, 6.7],
    size: [2.2, 3.4],
    props: [['tailorBarge', -4, 0.8]],
};

/** The rest of the city, across canals about 3 m wide. Nobody walks there. */
const city: Pick<Plan, 'at' | 'props'> = {
    at: [0, 0],
    props: [
        // To the north, further back behind the square.
        ['cityNorthPlain', -28, -18.6],
        ['cityNorthTug', -14, -17.9],
        ['cityNorthPlain', 0, -19.5],
        ['cityNorthBoat', 14, -17.9],
        ['cityNorthPlain', 28, -18.6],
        ['canalBloom', -13.6, -11.7],
        ['canalBloom', -1.6, -13.4],
        ['canalBloom', 13.6, -11.7],
        ['closedBridge', 3.6, -13.4],
        // To the east and west. Every other one is turned around, so that they look different.
        ['citySide', 26.5, -7],
        ['citySide', 26.5, 7, 180],
        ['citySide', 26.5, 21],
        ['canalBloom', 20.4, -5.4, 90],
        ['canalBloom', 20.4, 6.6, 90],
        ['citySide', -27.1, -7, 180],
        ['citySide', -27.1, 7],
        ['citySide', -27.1, 21, 180],
        ['canalBloom', -21.1, -5.4, 90],
        ['canalBloom', -21.1, 6.6, 90],
        // To the south, low, and closer behind the tailor's barge.
        ['citySouthDecks', -14.2, 17.7],
        ['citySouthDecks', 0, 15.1, 180],
        ['citySouthDecks', 14.2, 16.8],
        ['canalBloom', -13.6, 13.2],
        ['canalBloom', 0, 10.6],
        ['canalBloom', 13.6, 12.3],
        // It will be there next year, too.
        ['floatingCrate', 20.6, 1, 30],
    ],
};

export const town = {
    // Everything one can walk on has to be within this.
    width: 46,
    height: 30,
    ...layDecks([square, ferry, yard, market, home, tailor, ...seams], city),
} satisfies RoomDef;
