import type { PropDef } from '../sim/api.ts';

/** The kit of Slackwater Row, from `npm run models:slackwater`. Only the colours of fires are ours. */
const kit = (file: string) => ({
    name: 'file' as const,
    file: `slackwater/${file}`,
    color: 0xffffff,
});

const STALL = { width: 2.5, depth: 2 };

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
    workshopBack: { solid: { width: 7.9, depth: 0.7 } },
    workshopSide: { solid: { width: 0.4, depth: 4 } },
    workshopBench: { solid: { width: 2.8, depth: 0.8 } },
    workshopTools: { solid: { width: 1.6, depth: 1.6 } },
    workshop: {
        model: { ...kit('workshop'), light: { color: 0xffe4c4, intensity: 55, range: 11 } },
    },
    /** Lies east to west. Its east end is free to stand on. */
    tailorBarge: {
        model: { ...kit('tailorBarge'), light: { color: 0xffb890, intensity: 40, range: 9 } },
    },
    marketStallFood: {
        solid: STALL,
        model: { ...kit('marketStallFood'), light: { color: 0xffd09a, intensity: 35, range: 8 } },
    },
    marketStallParts: {
        solid: STALL,
        model: { ...kit('marketStallParts'), light: { color: 0xffd8b0, intensity: 35, range: 8 } },
    },
    marketStallGreens: {
        solid: STALL,
        model: { ...kit('marketStallGreens'), light: { color: 0xffd09a, intensity: 35, range: 8 } },
    },
    curioStall: {
        solid: { width: 2.4, depth: 2.3 },
        model: { ...kit('curioStall'), light: { color: 0xc4c8ff, intensity: 35, range: 8 } },
    },
} satisfies Record<string, PropDef>;
