import type { PropDef, TilesetDef } from '../../sim/api.ts';
import { rooms } from '../allRooms.ts';
import type { PlaceDef } from '../definePlace.ts';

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

/** Clutter, mostly for corners. One can walk through it. */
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
    /** Fills a square of 4 m in a room. */
    wreckedBoat: { solid: { width: 1.9, depth: 1.3 }, model: { ...kit('cornerBoat'), scale: 1.8 } },
} satisfies Record<string, PropDef>;

const tileset = {
    ambience: 'sunkenHarbour',
    name: 'Harbour',
    moods: {
        // The first two chosen by the user on 2026-12-29.
        stormy: { name: 'Stormy', shade: 0x0a4cff, light: 0xa8ffe6, purity: 1.4, contrast: 1.35 },
        abyssal: { name: 'Abyssal', shade: 0x00a0b8, light: 0xffc890, purity: 1.5, contrast: 1.35 },
        sunset: { name: 'Sunset', shade: 0xb02458, light: 0xffa860, purity: 1.4, contrast: 1.3 },
    },
    isMisty: true,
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

/** One on every cell, too low to hide anyone. */
const crates = (name: string, prop: keyof typeof harbourProps) => ({
    ...{ name, columns: 2, rows: 1 },
    piece: { prop, fills: 'cell', turn: 'mixed' } as const,
});

export const drownedHarbour = {
    tileset,
    rooms: [
        { drawn: rooms.bentQuay, weight: 1 },
        { drawn: rooms.quayCrossing, weight: 1 },
        { drawn: rooms.warehouseRing, weight: 1 },
        { drawn: rooms.longQuay, weight: 1 },
        { drawn: rooms.boatSheds, weight: 1 },
        { drawn: rooms.brokenWall, weight: 1 },
        { drawn: rooms.cargoYard, weight: 1 },
        { drawn: rooms.dryDock, weight: 1 },
        { drawn: rooms.bigHubLikeHallway, weight: 1 },
        { rolled: 'box', weight: 0.4 },
        { rolled: 'round', weight: 0.2 },
        { rolled: 'hall', weight: 0.2 },
    ],
    layout: { path: 10, branches: [3, 6], loops: 2, fights: 8, room: [6, 9], end: 11 },
    pieces: [
        { name: 'Boat', columns: 2, rows: 2, piece: { prop: 'wreckedBoat', fills: 'block' } },
        crates('Crates', 'cornerCrates'),
        crates('Buoys', 'cornerBuoys'),
        crates('Anchor', 'cornerAnchor'),
        crates('Nets', 'cornerNets'),
    ],
    monsters: [
        [
            { kind: 'runt', role: 'melee', until: 1 },
            { kind: 'quillRat', role: 'ranged' },
        ],
        // The runts have grown up, which is not a new kind to learn.
        [
            { kind: 'swarmRat', role: 'melee' },
            { kind: 'grunt', role: 'melee' },
            { kind: 'rimeling', role: 'melee' },
        ],
        [
            { kind: 'spitter', role: 'ranged' },
            { kind: 'emberSpitter', role: 'ranged' },
        ],
        [{ kind: 'brute', role: 'melee' }],
        [{ kind: 'mender', role: 'support' }],
    ],
    boss: 'unhugged',
    victory: 'The Unhugged has finally been hugged',
    opens: 'byChance',
} as const satisfies PlaceDef;
