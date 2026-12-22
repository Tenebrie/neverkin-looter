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
    /** The bar, 11 m wide. Its light is the bar's own, and the terrace has more. */
    innsmouth: {
        model: { ...kit('innsmouth'), light: { color: 0xffc890, intensity: 80, range: 9 } },
    },
    drumTable: { solid: 0.6, model: kit('drumTable') },
    hatchTable: { solid: 0.75, model: kit('hatchTable') },
    bucketStool: { solid: 0.25, model: kit('bucketStool') },
    woodStool: { solid: 0.25, model: kit('woodStool') },
    carBench: { solid: 0.7, model: kit('carBench') },
    menuBoard: { solid: 0.4, model: kit('menuBoard') },
    barrelLantern: {
        solid: 0.38,
        model: { ...kit('barrelLantern'), light: { color: 0xffb060, intensity: 28, range: 7 } },
    },
    terraceLights: {
        model: { ...kit('terraceLights'), light: { color: 0xffcc98, intensity: 65, range: 11 } },
    },
    /** The players' storage. */
    luggageOffice: {
        model: { ...kit('luggageOffice'), light: { color: 0xe0f0b0, intensity: 30, range: 7 } },
    },
} satisfies Record<string, PropDef>;
