import type { RoomDef } from '../sim/api.ts';
import type { actors } from './allActors.ts';
import type { entities } from './allEntities.ts';
import type { props } from './allProps.ts';
import type { DeckPlan } from './deckLayout.ts';
import { layDecks } from './deckLayout.ts';
import { TOWN_SCALE } from './townScale.ts';

// Slackwater Row: a block of the Barges, as mapped in `docs/slackwaterRow.md`. North is up, which is towards
// -y. Everything is placed from the middle of its deck, and turns with it, see `deckLayout.ts`.

/** Lamp posts are taller still, so that nobody walks into the lantern with their antlers. */
const LAMP = 1.15;

type Plan = DeckPlan<keyof typeof props, keyof typeof entities, keyof typeof actors>;

// The decks were joined for good long ago, so the town is one floor. Its ways are kept free: the middle of
// the square, the strip in front of everything that sells or serves, and the corners where three decks
// meet. `npm run town:paths` measures them.

/** From (0, -3), so players start on the mark, 3 to the south of its middle, which stays empty. */
const square: Plan = {
    at: [0, -3],
    size: [12, 18],
    surface: 'metal',
    entities: [
        ['riftstone', 0, -5],
        ['clerk', -4, -2.84, 3],
        ['technician', 1.6, -3.85, -60],
    ],
    props: [
        ['squareDeck', 0, 0],
        ['luggageOffice', -4, -2.9, 3],
        // The portal of an open rift fills it, see `rift.portal`.
        ['riftGate', 3.9, -5],
        ['riftGatePost', 2.3, -5.8],
        ['riftGatePost', 5.5, -5.8],
        // At the end of the bridge to the rest of the city.
        ['closedGate', -3.9, -8.75],
        ['lampPost', -5.4, 8.4, 0, LAMP],
        ['lampPost', 5.4, 8.4, 180, LAMP],
        ['lowRail', -2.6, 8.75],
        ['coiledRope', 1.2, 8.1],
    ],
};

/** The terrace takes up the lanes, whatever is painted on them. */
const ferry: Plan = {
    at: [-13.1, -4],
    size: [13, 12],
    turn: -1,
    surface: 'metal',
    entities: [
        ['bartender', -1, -2.35],
        // Behind a table, for whoever comes to lose.
        ['gambler', -4.7, 2.95],
    ],
    props: [
        ['ferryDeck', 0, 0],
        ['innsmouth', -0.8, -3.3],
        ['barrelLantern', -5.6, 2.45],
        ['menuBoard', 5.1, -0.7, -8],
        // South of the way along the bar.
        ['terraceLights', -1.6, 2.2],
        ['mastFoot', -6.1, 2.2],
        ['mastFoot', 2.9, 2.2],
        // Tables with room to walk between them, also for a deer.
        ['drumTable', -4.7, 3.9],
        ['bucketStool', -5.8, 4.3],
        ['woodStool', -4.1, 5, 20],
        ['carBench', 0.1, 2.7, -6],
        ['hatchTable', 0.3, 3.75, 4],
        ['bucketStool', 1.7, 4.1],
        ['barrelLantern', -2.4, 5.95],
    ],
};

const yard: Plan = {
    at: [12.6, -4],
    size: [12, 12],
    surface: 'wood',
    turn: 1,
    // Beside the workshop, out of the way.
    actors: [['targetDummy', -4.2, -3.6, 30]],
    entities: [
        ['mechanic', 1.05, -4],
        ['curioDealer', 2.99, 3.71, -38],
    ],
    props: [
        ['yardDeck', 0, 0],
        ['workshop', 1.8, -3.5],
        ['workshopBack', 1.8, -5.5],
        ['workshopSide', -2, -3.4],
        ['workshopSide', 5.6, -3.4],
        ['workshopBench', 0.4, -4.1],
        ['workshopTools', 4.3, -4],
        // In the corner, turned to whoever comes from the square or the workshop.
        ['curioStall', 4, 3.8, -38],
        ['lampPost', 5.4, 0, 0, LAMP],
    ],
};

/** The stalls stand around an open middle. The food stall turns its back to the south. */
const market: Plan = {
    at: [12.9, 6.7],
    size: [12, 8],
    surface: 'wood',
    turn: -1.5,
    entities: [
        ['cook', -2.45, 2.35, -70],
        ['partsDealer', 2.82, -2.43, -34],
        ['gardener', 4.89, 1.2, -75],
    ],
    props: [
        ['marketDeck', 0, 0],
        ['marketStallFood', -0.6, 2.7, 176],
        ['marketStallParts', 2.6, -2.1, -34],
        ['marketStallGreens', 4.5, 1.3, -75],
        ['lampPost', -5.4, 3.4, 0, LAMP],
        ['lowRail', 3.4, 3.75],
    ],
};

/** Three cabins around a fire. The north-east corner stays free for the ways in. */
const home: Plan = {
    at: [-12.6, 7.2],
    size: [12, 9],
    surface: 'wood',
    turn: 1.5,
    entities: [['hugStatue', 4.3, 2.9]],
    props: [
        ['homeDeck', 0, 0],
        ['containerHome', -4, -2.8, 0, 1.12],
        ['doorsHome', 0.2, -2.8, 0, 1.12],
        ['deckhouse', -4.25, 1.4, 90, 1.1],
        ['rainBarrel', -2.9, -0.95],
        ['bucketPlants', 2.9, -3.6],
        ['bench', 0, 0.9],
        ['fireBarrel', -0.4, 2.4],
        ['toyBoat', 0.9, 3.8],
        ['washingLine', -3.2, 4.15],
    ],
};

/** How long one can walk on each, in metres. */
const SEAMS = { longSeam: 11.6, shortSeam: 4.6, seamPatch: 1.6 };

/** The Extra part of town: nobody needs anything here. A choir rehearses on it. */
const extra: Plan = {
    at: [12.1, 14.4],
    size: [8.6, 4],
    surface: 'wood',
    entities: [
        ['frogBass', -2.1, -1.4],
        ['frogBaritone', -1.23, -1.45],
        ['frogTenor', -0.36, -1.5],
        ['frogCountertenor', 0.51, -1.5],
        ['frogAlto', 1.38, -1.5],
        ['frogMezzo', 2.25, -1.5],
        ['frogSoprano', 3.12, -1.45],
        ['frogTreble', 3.99, -1.4],
    ],
    props: [
        ['choirRaft', 0, 0],
        ['barrelLantern', -3.8, 1.5],
        ['listener', 5.9, -0.1],
    ],
};

/** From the market to the Extra part. */
const gangway: Plan = {
    at: [8.75, 11.55],
    // Longer than it looks, so that it reaches well onto both decks.
    size: [4.6, 1.7],
    turn: 90,
    surface: 'wood',
    props: [['plankGangway', 0, 0]],
};

/** Where two decks are joined, from north to south. With a turn of 90, from west to east. */
const seam = (kind: keyof typeof SEAMS, x: number, y: number, turn = 0): Plan => ({
    at: [x, y],
    // Wider than it looks, so that it reaches well onto both decks.
    size: [3, SEAMS[kind]],
    surface: 'metal',
    turn,
    props: [[kind, 0, 0]],
});

const seams = [
    seam('longSeam', -6.3, -4, -0.5),
    seam('longSeam', 6.3, -4, 0.5),
    seam('shortSeam', -6.3, 4.1, 1),
    seam('shortSeam', 6.4, 4.1, -1),
    // Where three decks meet.
    seam('seamPatch', -6.4, 1.75),
    seam('seamPatch', 6.4, 1.75),
    seam('longSeam', -12.8, 2.35, 90),
    seam('longSeam', 12.8, 2.35, 90),
];

/** The free end of the tailor's barge, which lies along the south of the square. */
const tailor: Plan = {
    at: [4, 6.7],
    size: [2.2, 3.4],
    surface: 'wood',
    entities: [['tailor', -0.1, 0.8]],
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
        ['closedBridge', -3.9, -13.4],
        // To the east and west. Every other one is turned around, so that they look different.
        ['citySide', 26.5, -7],
        ['citySide', 26.5, 7, 180],
        ['citySide', 26.5, 21],
        ['canalBloom', 20.4, -5.4, 90],
        ['canalBloom', 20.4, 6.6, 90],
        ['citySide', -27.1, -7, 180],
        ['citySide', -27.1, 7],
        ['citySide', -27.1, 21, 180],
        // A second row, for the city to go on as far as one can see.
        ['citySide', 35.7, -9, 180],
        ['citySide', 35.7, 5],
        ['citySide', 35.7, 19, 180],
        ['citySide', -36.3, -9],
        ['citySide', -36.3, 5, 180],
        ['citySide', -36.3, 19],
        ['cityNorthPlain', 42, -20.2],
        ['cityNorthPlain', -42, -20.2],
        ['canalBloom', -21.1, -5.4, 90],
        ['canalBloom', -21.1, 6.6, 90],
        // To the south, low, and closer behind the tailor's barge.
        ['citySouthDecks', -14.2, 17.7],
        ['citySouthDecks', 0, 15.1, 180],
        ['citySouthDecks', 14.2, 20.6],
        ['canalBloom', -13.6, 13.2],
        ['canalBloom', 0, 10.6],
        ['canalBloom', 13.6, 12.3],
        // It will be there next year, too.
        ['floatingCrate', 20.6, 1, 30],
    ],
};

export const town = {
    // Everything one can walk on has to be within this.
    width: 60,
    height: 46,
    ambience: 'harbourTown',
    // Lamplight at home, and the night over the sea around it.
    mood: { shade: 0x4a6a96, light: 0xffe9cf, purity: 1.04, contrast: 1, sky: 0x19232c },
    // The seams come last, so that a step sounds like the deck wherever there is one.
    ...layDecks(
        [square, ferry, yard, market, home, tailor, extra, gangway, ...seams],
        city,
        TOWN_SCALE,
    ),
} satisfies RoomDef;
