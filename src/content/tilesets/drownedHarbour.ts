import type { PropDef, TilesetDef } from '../../sim/api.ts';

// The first memory of the Bloom, see docs/drownedHarbour.md: a harbour at night, decades under water.
// Its pieces come from `npm run models:harbour`.

const LAMP_RANGE = 13;

const kit = (file: string) => ({
    name: 'file' as const,
    file: `harbour/${file}`,
    color: 0xffffff,
});

const lamp = (color: number, intensity: number) => ({
    ...kit('signalLamp'),
    color,
    tintsGlow: true,
    light: { color, intensity, range: LAMP_RANGE },
});

/** What lies in corners. One can walk through it. */
const corner = (file: string) => ({ avoidsWalls: true, model: kit(file) });

/** Pillars are as wide as the pillars of a dungeon may be, whatever they look like. */
const PILLAR = 0.85;

export const harbourProps = {
    craneLeg: { isTall: true, solid: PILLAR, model: kit('craneLeg') },
    drumStack: { isTall: true, solid: PILLAR, model: kit('drumStack') },
    mooringPost: { solid: PILLAR, model: kit('mooringPost') },
    /** Stand where the way to the boss goes on. */
    wayLamp: { model: lamp(0xffc930, 55) },
    /** Stand where a side room is. */
    sideLamp: { model: lamp(0x2f86ff, 70) },
    bloomGrowth: {
        solid: 0.5,
        model: { ...kit('bloomGrowth'), light: { color: 0x58e0a0, intensity: 22, range: 8 } },
    },
    cornerNets: corner('cornerNets'),
    cornerCrates: corner('cornerCrates'),
    cornerBuoys: corner('cornerBuoys'),
    cornerAnchor: corner('cornerAnchor'),
    cornerBoat: corner('cornerBoat'),
} satisfies Record<string, PropDef>;

export const drownedHarbour = {
    ambience: 'sunkenHarbour',
    walls: {
        pieces: [
            { file: 'harbour/wallBrick', weight: 10 },
            // Its tyre stands out in a row of them.
            { file: 'harbour/wallConcrete', weight: 8, inRow: 2 },
            { file: 'harbour/wallPiling', weight: 8 },
            { file: 'harbour/wallTimber', weight: 6 },
            { file: 'harbour/wallContainers', weight: 9, cells: 2, apart: 16, facesCamera: true },
            { file: 'harbour/wallWarehouse', weight: 8, cells: 2, apart: 18, facesCamera: true },
            { file: 'harbour/wallDoorTooHigh', weight: 3, apart: 30, facesCamera: true },
            { file: 'harbour/wallStairs', weight: 3, apart: 30, facesCamera: true },
        ],
        repeat: 0.45,
        top: { edge: 0x2c3a48, back: 0x0d141c },
        shade: 0x2e3d4e,
    },
    ground: {
        surface: 'stone',
        slabs: { width: 2.8, depth: 2, colors: [0x626d77, 0x6f7a83] },
        cobbles: { width: 0.44, depth: 0.32, colors: [0x59646e, 0x6c767f], share: 0.22 },
        tracks: { color: 0x8a949c, gauge: 1.45, share: 0.3 },
        line: { color: 0xb9b8a8, fromWall: 0.95, share: 0.35 },
        growth: { color: 0x3a6b54, glow: 0.1 },
        wet: 0.45,
    },
    props: {
        pillars: ['craneLeg', 'drumStack', 'mooringPost'],
        wayLamp: 'wayLamp',
        sideLamp: 'sideLamp',
        growth: 'bloomGrowth',
        corners: ['cornerNets', 'cornerCrates', 'cornerBuoys', 'cornerAnchor', 'cornerBoat'],
    },
} as const satisfies TilesetDef;
