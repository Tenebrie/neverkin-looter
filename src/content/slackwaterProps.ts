import type { PropDef } from '../sim/api.ts';

/** The kit of Slackwater Row, from `npm run models:slackwater`. Only the colours of fires are ours. */
const kit = (file: string) => ({
    name: 'file' as const,
    file: `slackwater/${file}`,
    color: 0xffffff,
});

const STALL = { width: 2.5, depth: 2 };

const CABIN = { width: 3.5, depth: 2.5 };

/** What comes through the curtains of a cabin, onto the deck around it. */
const warmWindows = { color: 0xffc890, intensity: 26, range: 8 };

/** A single lamp of the city around the town, dimmer than those of the town. */
const cityLamp = { color: 0xffb868, intensity: 24, range: 8 };

/** Decks, what stands on them, and what floats around them. */
export const slackwaterProps = {
    plankDeck: { model: kit('plankDeck') },
    pontoon: { model: kit('pontoon') },
    gangplank: { model: kit('gangplank') },
    hullEdge: { model: kit('hullEdge') },
    bollard: { solid: 0.35, model: kit('bollard') },
    coiledRope: { model: kit('coiledRope') },
    lampPost: {
        solid: 0.25,
        model: { ...kit('lampPost'), light: { color: 0xffb060, intensity: 50, range: 10 } },
    },
    stringLights: {
        model: { ...kit('stringLights'), light: { color: 0xffc078, intensity: 45, range: 10 } },
    },
    crates: { solid: 0.9, model: kit('crates') },
    barrel: { solid: 0.35, model: kit('barrel') },
    fireBarrel: {
        solid: 0.45,
        hum: 'fire',
        model: {
            ...kit('fireBarrel'),
            color: 0xff8a30,
            light: { color: 0xff8040, intensity: 55, range: 11 },
        },
    },
    washingLine: { model: kit('washingLine') },
    clutter: { model: kit('clutter') },
    /** The five decks of the map in docs/slackwaterRow.md. */
    squareDeck: { model: kit('squareDeck') },
    ferryDeck: { model: kit('ferryDeck') },
    yardDeck: { model: kit('yardDeck') },
    marketDeck: { model: kit('marketDeck') },
    homeDeck: { model: kit('homeDeck') },
    /** Plates and boards over the gap between two decks, from north to south. */
    longSeam: { model: kit('longSeam') },
    shortSeam: { model: kit('shortSeam') },
    seamPatch: { model: kit('seamPatch') },
    plankGangway: { model: kit('plankGangway') },
    steelGangway: { model: kit('steelGangway') },
    tyreFenders: { model: kit('tyreFenders') },
    boatFenders: { model: kit('boatFenders') },
    mooringRopes: { model: kit('mooringRopes') },
    lowRail: { model: kit('lowRail') },
    ropeRail: { model: kit('ropeRail') },
    rowingBoat: { model: kit('rowingBoat') },
    lightBuoy: {
        model: { ...kit('lightBuoy'), light: { color: 0xff9a80, intensity: 7, range: 6 } },
    },
    floatingCrate: { model: kit('floatingCrate') },
    bloomPatch: {
        model: { ...kit('bloomPatch'), light: { color: 0x58e0a0, intensity: 6, range: 4 } },
    },
    bloomFringe: { model: kit('bloomFringe') },
    waterLadder: { model: kit('waterLadder') },
    /** Out in the water, where nobody walks. */
    neighbourBarge: {
        model: { ...kit('neighbourBarge'), light: { color: 0xffb060, intensity: 40, range: 11 } },
    },
    neighbourHouseboat: {
        model: {
            ...kit('neighbourHouseboat'),
            light: { color: 0xffb060, intensity: 40, range: 9 },
        },
    },
    leaningMast: {
        model: { ...kit('leaningMast'), light: { color: 0xffb060, intensity: 30, range: 8 } },
    },
    sunkenWreck: {
        model: { ...kit('sunkenWreck'), light: { color: 0x58e0a0, intensity: 16, range: 7 } },
    },

    /** Walls and furniture of the workshop, which one can walk into. */
    workshopBack: { isTall: true, solid: { width: 7.9, depth: 0.7 } },
    workshopSide: { isTall: true, solid: { width: 0.4, depth: 4 } },
    workshopBench: { solid: { width: 4, depth: 1.8 } },
    workshopTools: { solid: { width: 2.4, depth: 2.4 } },
    workshop: {
        model: { ...kit('workshop'), light: { color: 0xffe4c4, intensity: 55, range: 11 } },
    },
    /** Lies east to west. Its east end is free to stand on. */
    tailorBarge: {
        model: { ...kit('tailorBarge'), light: { color: 0xffb890, intensity: 40, range: 9 } },
    },
    marketStallFood: {
        isTall: true,
        hum: 'soup',
        solid: STALL,
        model: { ...kit('marketStallFood'), light: { color: 0xffd09a, intensity: 35, range: 8 } },
    },
    marketStallParts: {
        isTall: true,
        solid: STALL,
        model: { ...kit('marketStallParts'), light: { color: 0xffd8b0, intensity: 35, range: 8 } },
    },
    marketStallGreens: {
        isTall: true,
        solid: STALL,
        model: { ...kit('marketStallGreens'), light: { color: 0xffd09a, intensity: 35, range: 8 } },
    },
    curioStall: {
        isTall: true,
        solid: { width: 2.4, depth: 2.3 },
        model: { ...kit('curioStall'), light: { color: 0xc4c8ff, intensity: 35, range: 8 } },
    },
    /** The bar, 11 m wide. Its light is the bar's own, and the terrace has more. */
    innsmouth: {
        isTall: true,
        solid: { width: 11.2, depth: 4.6 },
        model: { ...kit('innsmouth'), light: { color: 0xffc890, intensity: 80, range: 9 } },
    },
    /** Stools give way, so that nobody gets stuck between them. */
    drumTable: { solid: 0.6, model: kit('drumTable') },
    hatchTable: { solid: 0.75, model: kit('hatchTable') },
    bucketStool: { model: kit('bucketStool') },
    woodStool: { model: kit('woodStool') },
    carBench: { solid: 0.7, model: kit('carBench') },
    menuBoard: { solid: 0.4, model: kit('menuBoard') },
    barrelLantern: {
        solid: 0.38,
        model: { ...kit('barrelLantern'), light: { color: 0xffb060, intensity: 28, range: 7 } },
    },
    /** Where one of the two masts of the terrace's lights stands. */
    mastFoot: { solid: 0.25 },
    terraceLights: {
        model: { ...kit('terraceLights'), light: { color: 0xffcc98, intensity: 65, range: 11 } },
    },
    /** The players' storage. */
    luggageOffice: {
        isTall: true,
        solid: { width: 3.7, depth: 1.9 },
        model: { ...kit('luggageOffice'), light: { color: 0xe0f0b0, intensity: 30, range: 7 } },
    },
    deckhouse: { isTall: true, solid: CABIN, model: { ...kit('deckhouse'), light: warmWindows } },
    containerHome: {
        isTall: true,
        solid: CABIN,
        model: { ...kit('containerHome'), light: warmWindows },
    },
    doorsHome: { isTall: true, solid: CABIN, model: { ...kit('doorsHome'), light: warmWindows } },
    bench: { solid: 0.5, model: kit('bench') },
    bucketPlants: { solid: 0.55, model: kit('bucketPlants') },
    toyBoat: { solid: 0.55, model: kit('toyBoat') },
    rainBarrel: { solid: 0.35, model: kit('rainBarrel') },
    /** Where rifts open. The `portal` fills it when it stands at the same place and turn. */
    riftGate: {
        model: { ...kit('riftGate'), light: { color: 0xff9a40, intensity: 12, range: 6 } },
    },
    /** A mast of the gate and its strut, 1.6 to either side of its middle and 0.8 behind it. */
    riftGatePost: { isTall: true, solid: { width: 0.5, depth: 2.2 } },

    /** Behind the market, for the choir of `frogChoir.ts`. */
    choirRaft: { model: kit('choirRaft') },
    /** In the sea to the east of the raft, for whoever stays on it a while. */
    listener: {
        model: {
            name: 'listener',
            color: 0x2f5a60,
            waitsFor: { at: { x: -7.6, y: 0.2 }, width: 11.2, depth: 5.4 },
        },
    },

    /** The rest of the city, across the canals, where nobody walks. Quays face the town. */
    cityNorthPlain: { model: { ...kit('cityNorthPlain'), light: cityLamp } },
    cityNorthBoat: { model: { ...kit('cityNorthBoat'), light: cityLamp } },
    cityNorthTug: { model: { ...kit('cityNorthTug'), light: cityLamp } },
    citySide: { model: { ...kit('citySide'), light: cityLamp } },
    citySouthDecks: { model: { ...kit('citySouthDecks'), light: cityLamp } },
    canalBloom: { model: kit('canalBloom') },
    /** Its gate, which is on a deck. */
    closedGate: { isTall: true, solid: { width: 2.2, depth: 0.5 } },
    closedBridge: { model: { ...kit('closedBridge'), light: cityLamp } },
} satisfies Record<string, PropDef>;
