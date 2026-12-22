import type { PropDef } from '../sim/api.ts';

/** The kit of Slackwater Row, from `npm run models:slackwater`. Only the colours of fires are ours. */
const kit = (file: string, turn = 0) => ({
    name: 'file' as const,
    file: `slackwater/${file}`,
    color: 0xffffff,
    turn,
});

/** The first corner of Slackwater Row: decks, the sea around them, and what stands on them. */
export const slackwaterProps = {
    sea: { model: { name: 'sea', width: 50, depth: 38, color: 0x2a7a55 } },
    seaNorth: { model: { name: 'sea', width: 36, depth: 41, color: 0x2a7a55 } },
    /** Keeps everyone out of the water between two decks. */
    seaEdge: { solid: 0.55 },
    plankDeck: { model: kit('plankDeck') },
    pontoon: { model: kit('pontoon') },
    gangplank: { model: kit('gangplank') },
    /** Faces south. */
    hullEdge: { model: kit('hullEdge') },
    hullEdgeEast: { model: kit('hullEdge', Math.PI / 2) },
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
        model: {
            ...kit('fireBarrel'),
            color: 0xff8a30,
            light: { color: 0xff8040, intensity: 55, range: 11 },
        },
    },
    washingLine: { model: kit('washingLine') },
    clutter: { model: kit('clutter') },
    /** The five decks of the map in docs/slackwaterRow.md, not turned yet. */
    squareDeck: { model: kit('squareDeck') },
    ferryDeck: { model: kit('ferryDeck') },
    yardDeck: { model: kit('yardDeck') },
    marketDeck: { model: kit('marketDeck') },
    homeDeck: { model: kit('homeDeck') },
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
    /** Out in the water, where nobody walks. Their light shines from their origin. */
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
} satisfies Record<string, PropDef>;
