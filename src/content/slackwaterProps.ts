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
    workshop: {
        model: { ...kit('workshop'), light: { color: 0xffe4c4, intensity: 55, range: 11 } },
    },
    /** Lies east to west. Its east end is free to stand on. */
    tailorBarge: {
        model: { ...kit('tailorBarge'), light: { color: 0xffb890, intensity: 40, range: 9 } },
    },
    marketStallFood: {
        model: { ...kit('marketStallFood'), light: { color: 0xffd09a, intensity: 35, range: 8 } },
    },
    marketStallParts: {
        model: { ...kit('marketStallParts'), light: { color: 0xffd8b0, intensity: 35, range: 8 } },
    },
    marketStallGreens: {
        model: { ...kit('marketStallGreens'), light: { color: 0xffd09a, intensity: 35, range: 8 } },
    },
    curioStall: {
        model: { ...kit('curioStall'), light: { color: 0xc4c8ff, intensity: 35, range: 8 } },
    },
} satisfies Record<string, PropDef>;
