import type { PropDef, TilesetDef } from '../../sim/api.ts';
import { rooms } from '../allRooms.ts';
import type { PlaceDef } from '../definePlace.ts';
import { drownedHarbour } from './drownedHarbour.ts';

// The third memory of the Bloom, see docs/longWaltz.md: a sunken ocean liner, as somebody remembers it who only ever heard it.
// A first look, of which nothing is final. Its pieces come from `npm run models:liner`.

const kit = (file: string) => ({
    name: 'file' as const,
    file: `liner/${file}`,
    color: 0xffffff,
});

/** The sea behind the windows. A greenish teal, so that nobody takes it for the blue of a side lamp. */
const SEA = 0x4fe0c8;
/** Pale as wax, so that nobody takes it for the amber of a way lamp. */
const CANDLE = 0xffe6cf;

const LAMP_RANGE = 13;
const lamp = (file: string, color: number, intensity: number) => ({
    ...kit(file),
    color,
    tintsGlow: true,
    light: { color, intensity, range: LAMP_RANGE },
});

/** Clutter, mostly for corners. One can walk through it. */
const corner = (file: string) => ({ avoidsWalls: true, model: kit(file) });

/** What the sea shines into a room through a window this wide, and how far in. */
const sea = (width: number, length: number, intensity: number) => ({
    ...{ color: SEA, intensity, range: 7 },
    window: { width, length },
});

export const linerProps = {
    fallenChandelier: {
        solid: 0.85,
        model: { ...kit('fallenChandelier'), light: { color: CANDLE, intensity: 42, range: 12 } },
    },
    saloonColumn: { isTall: true, solid: 0.6, model: kit('saloonColumn') },
    /** Stand where the way to the boss goes on. */
    lanternWay: { model: lamp('lanternWay', 0xffb02e, 58) },
    /** Stand where a side room is. Lower and round, for whoever doesn't see their colours. */
    lanternSide: { model: lamp('lanternSide', 0x2f86ff, 70) },
    kelpGrowth: {
        ...corner('kelpGrowth'),
        model: { ...kit('kelpGrowth'), light: { color: 0x7be06a, intensity: 20, range: 8 } },
    },
    fallenChairs: corner('fallenChairs'),
    droppedLuggage: corner('droppedLuggage'),
    /** Where the light of a chandelier falls that nobody sees. */
    crystalDrops: {
        model: { ...kit('crystalDrops'), light: { color: CANDLE, intensity: 62, range: 11 } },
    },
    lostChair: { model: kit('lostChair') },
    eveningShoes: { model: kit('eveningShoes') },
    velvetSofa: { model: kit('velvetSofa') },
    longTable: { model: kit('longTable') },
    tableHeap: {
        isTall: true,
        solid: { width: 3.9, depth: 3.9 },
        model: kit('tableHeap'),
    },
    /** One table in it is still laid. Once in a room. */
    tableHeapLaid: {
        isTall: true,
        solid: { width: 3.9, depth: 3.9 },
        model: kit('tableHeapLaid'),
    },
    luggageStack: {
        isTall: true,
        solid: { width: 3.9, depth: 3.9 },
        model: kit('luggageStack'),
    },
    steamerTrunk: { model: kit('steamerTrunk') },
    grandStaircase: {
        isTall: true,
        solid: { width: 11.9, depth: 11.9 },
        model: { ...kit('grandStaircase'), light: { color: CANDLE, intensity: 95, range: 15 } },
    },
    grandPiano: {
        isTall: true,
        solid: { width: 2.4, depth: 3.4 },
        model: kit('grandPiano'),
    },
    /** Takes the place of a wall, at the top of a room. */
    greatWindow: {
        isTall: true,
        solid: { width: 7.9, depth: 1.9 },
        model: { ...kit('greatWindow'), light: { ...sea(6.6, 6.4, 40), range: 11 } },
    },
} satisfies Record<string, PropDef>;

const tileset = {
    ambience: 'sunkenHarbour',
    name: 'Waltz',
    moods: {
        golden: { name: 'Golden', shade: 0x8a5a08, light: 0xffd060, purity: 1.4, contrast: 1.3 },
        midnight: {
            name: 'Midnight',
            shade: 0x1f3cff,
            light: 0xffb0d0,
            purity: 1.4,
            contrast: 1.3,
        },
        ghostly: { name: 'Ghostly', shade: 0x0a8a78, light: 0xd8ffe8, purity: 1.3, contrast: 1.3 },
    },
    air: {
        ambient: { color: 0xc8b6bc, strength: 2.5 },
        lamp: { color: 0xf0e0cc, strength: 1.3 },
    },
    walls: {
        pieces: [
            { file: 'liner/wallPanel', weight: 8 },
            { file: 'liner/wallPilaster', weight: 8 },
            { file: 'liner/wallCabin', weight: 5, inRow: 1 },
            {
                ...{ file: 'liner/wallPorthole', weight: 26, facesCamera: true },
                light: sea(1.5, 3.6, 7),
            },
            {
                ...{ file: 'liner/wallPortholeGrown', weight: 7, facesCamera: true, inRow: 1 },
                light: sea(1.5, 3.6, 7),
            },
            {
                ...{ file: 'liner/wallPortholeJelly', weight: 5, apart: 9, facesCamera: true },
                light: sea(1.5, 3.6, 7),
            },
            {
                ...{ file: 'liner/wallGallery', weight: 16, cells: 2, apart: 9, facesCamera: true },
                light: sea(3.4, 4.2, 14),
            },
            { file: 'liner/wallWrongDoor', weight: 4, cells: 2, apart: 45, facesCamera: true },
        ],
        repeat: 0.3,
        top: { edge: 0x3a2628, back: 0x120b0e },
        shade: 0x3a2c2e,
    },
    ground: {
        surface: 'wood',
        slabs: { width: 2, depth: 2, colors: [0x7d695a, 0x6d5c52], stagger: 0 },
        planks: { count: 4, contrast: 0.42 },
        shards: { width: 5.5, contrast: 0.36 },
        carpet: {
            color: 0x57303c,
            strip: { color: 0x94805a, width: 0.07 },
            stripes: { color: 0x7f6a48, width: 0.045, at: [0.32, 0.42] },
        },
        flood: { color: 0x2c8f88, reach: 2.9 },
        growth: { color: 0x3f6b3c, glow: 0.06 },
        wet: 0.5,
    },
    props: {
        pillars: ['fallenChandelier', 'saloonColumn'],
        wayLamp: 'lanternWay',
        sideLamp: 'lanternSide',
        growth: 'kelpGrowth',
        corners: ['fallenChairs', 'droppedLuggage'],
    },
} as const satisfies TilesetDef;

export const longWaltz = {
    tileset,
    rooms: [
        { drawn: rooms.boardingHall, weight: 1 },
        { drawn: rooms.shipPromenade, weight: 1, rule: 'once' },
        { drawn: rooms.diningSaloon, weight: 1, rule: 'once' },
        { drawn: rooms.grandStaircase, weight: 1, rule: { at: 3 } },
        { drawn: rooms.baggageRoom, weight: 1 },
        { drawn: rooms.musicRoom, weight: 1, rule: { at: 5 } },
        { drawn: rooms.shipGalley, weight: 1, rule: 'beside' },
        { drawn: rooms.cabinSuite, weight: 1, rule: 'beside' },
        { drawn: rooms.shipPlaceholderEnd, weight: 1 },
    ],
    layout: {
        path: 7,
        branches: [2, 4],
        loops: 0,
        fights: 8,
        sides: [2, 4],
        room: [6, 9],
        end: 11,
    },
    pieces: [
        { name: 'Long table', columns: 2, rows: 2, piece: { prop: 'longTable', fills: 'block' } },
        {
            name: 'Heap of tables',
            columns: 2,
            rows: 2,
            piece: { prop: 'tableHeap', fills: 'block' },
        },
        {
            name: 'Heap with a laid table',
            columns: 2,
            rows: 2,
            piece: { prop: 'tableHeapLaid', fills: 'block' },
        },
        { name: 'Luggage', columns: 2, rows: 2, piece: { prop: 'luggageStack', fills: 'block' } },
        {
            name: 'Steamer trunk',
            columns: 1,
            rows: 1,
            piece: { prop: 'steamerTrunk', fills: 'cell' },
        },
        { name: 'Sofa', columns: 1, rows: 1, piece: { prop: 'velvetSofa', fills: 'cell' } },
        { name: 'Column', columns: 1, rows: 1, piece: { prop: 'saloonColumn', fills: 'cell' } },
        {
            name: 'Fallen chandelier',
            columns: 1,
            rows: 1,
            piece: { prop: 'fallenChandelier', fills: 'cell' },
        },
        {
            name: 'Grand staircase',
            columns: 6,
            rows: 6,
            piece: { prop: 'grandStaircase', fills: 'block' },
        },
        {
            name: 'Great window',
            columns: 4,
            rows: 1,
            piece: { prop: 'greatWindow', fills: 'block' },
        },
        { name: 'Grand piano', columns: 2, rows: 2, piece: { prop: 'grandPiano', fills: 'block' } },
        ...(
            [
                ['Light of a chandelier', 'crystalDrops'],
                ['Chair', 'lostChair'],
                ['Shoes', 'eveningShoes'],
                ['Fallen chairs', 'fallenChairs'],
                ['Dropped luggage', 'droppedLuggage'],
                ['Kelp', 'kelpGrowth'],
            ] as const
        ).map(
            ([name, prop]) =>
                ({ name, columns: 1, rows: 1, piece: { prop, fills: 'spot' } }) as const,
        ),
    ],
    monsters: [
        [
            { kind: 'couple', role: 'melee' },
            { kind: 'waiter', role: 'ranged' },
            { kind: 'footsteps', role: 'melee', standsAmong: ['eveningShoes'] },
            {
                ...{ kind: 'steamerTrunk', role: 'melee', isAlone: true },
                standsAmong: ['luggageStack', 'steamerTrunk', 'droppedLuggage'],
            },
        ],
    ],
    // A placeholder: the harbour's stands in for its own, see docs/longWaltz.md.
    boss: drownedHarbour.boss,
    victory: 'The ship is quiet again',
    opens: 'whenAsked',
} as const satisfies PlaceDef;
