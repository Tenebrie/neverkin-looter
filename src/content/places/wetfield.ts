import type { PropDef, TilesetDef } from '../../sim/api.ts';
import { rooms } from '../allRooms.ts';
import type { PlaceDef } from '../definePlace.ts';

// The second memory of the Bloom, see docs/lastSale.md: a shopping mall on the evening of its closing sale, with the sea
// coming in. Its pieces come from `npm run models:wetfield`.

const kit = (file: string) => ({
    name: 'file' as const,
    file: `wetfield/${file}`,
    color: 0xffffff,
});

/** Paler than the tubes themselves, so that rose and grey-green stay what they are in it. */
const PINK = 0xffc6de;
const MINT = 0xc2f0e0;

/** What a tube shines on everything around it. */
const neon = (color: number, intensity: number, range = 9) => ({ color, intensity, range });

const LAMP_RANGE = 13;
const lamp = (file: string, color: number, intensity: number) => ({
    ...kit(file),
    color,
    tintsGlow: true,
    light: { color, intensity, range: LAMP_RANGE },
});

/** Clutter, mostly for corners. One can walk through it. */
const corner = (file: string) => ({ avoidsWalls: true, model: kit(file) });

/** They face the boss, wherever that is, and their hands are empty. Nobody needs to say what that means. */
const mannequin = (file: string) => ({ topples: 0.3, model: kit(file) });

const PILLAR = 0.75;

export const wetfieldProps = {
    columnPink: {
        isTall: true,
        solid: PILLAR,
        model: { ...kit('columnPink'), light: neon(PINK, 11, 10) },
    },
    columnMint: {
        isTall: true,
        solid: PILLAR,
        model: { ...kit('columnMint'), light: neon(MINT, 9, 10) },
    },
    /** Stand where the way to the boss goes on. */
    signpostWay: { model: lamp('signpostWay', 0xff3d9a, 58) },
    /** Stand where a side room is. Darker, lower and of another shape, for whoever doesn't see their colours. */
    signpostSide: { model: lamp('signpostSide', 0x5a4dff, 60) },
    fallenBags: corner('fallenBags'),
    fallenPalm: corner('fallenPalm'),
    mannequinWaiting: mannequin('mannequinWaiting'),
    mannequinListening: mannequin('mannequinListening'),
    mannequinLonging: mannequin('mannequinLonging'),
    /** Under a Doorbuster that sleeps. It stays behind when that runs off. */
    figureStand: { model: kit('figureStand') },
    planter: { isTall: true, solid: 0.95, model: kit('planter') },
    clothesRack: { model: kit('clothesRack') },
    parkedTrolleys: { model: kit('parkedTrolleys') },
    parkedTrolleysEnd: { model: kit('parkedTrolleysEnd') },
    tableIsland: { model: kit('tableIsland') },
    counter: { model: kit('counter') },
    glassFront: { model: kit('glassFront') },
    mallSign: {
        isTall: true,
        solid: { width: 7.9, depth: 1.9 },
        model: { ...kit('mallSign'), light: neon(PINK, 34, 11) },
    },
    escalator: { model: kit('escalator') },
    escalatorNarrow: { model: kit('escalatorNarrow') },
    escalatorToNowhere: {
        isTall: true,
        solid: { width: 3.6, depth: 3.9 },
        model: kit('escalatorToNowhere'),
    },
    upsideDownPalm: { model: kit('upsideDownPalm') },
    moonlight: { model: { ...kit('moonlight'), color: 0xd6e0f4, light: neon(0xd6e0f4, 42, 10) } },
    /** Pale cream, as amber says where to go. */
    teaWindow: {
        isTall: true,
        solid: { width: 7.9, depth: 1.9 },
        model: { ...kit('teaWindow'), light: neon(0xffe6c8, 46, 11) },
    },
    teaCupFirst: { model: kit('teaCupFirst') },
    teaCupSecond: { model: kit('teaCupSecond') },
    teaCupThird: { model: kit('teaCupThird') },
    teaCupFourth: { model: kit('teaCupFourth') },
    shopBench: { solid: { width: 2.3, depth: 0.8 }, model: kit('shopBench') },
    dryFountain: { model: { ...kit('dryFountain'), light: neon(PINK, 40, 13) } },
    /** Where the water comes up, see `divaStage.ts`. */
    grateRound: { model: kit('grateRound') },
    grateStar: { model: kit('grateStar') },
} satisfies Record<string, PropDef>;

const tileset = {
    ambience: 'drownedMall',
    name: 'Wetfield',
    moods: {
        // The first two chosen by the user on 2026-12-29.
        vapor: { name: 'Vapor', shade: 0x2a5cff, light: 0xff8fc0, purity: 1.45, contrast: 1.25 },
        candy: { name: 'Candy', shade: 0xd01f8f, light: 0x7ff0dc, purity: 1.5, contrast: 1.2 },
        neon: { name: 'Neon', shade: 0x7a1fff, light: 0xffb070, purity: 1.5, contrast: 1.35 },
    },
    air: {
        ambient: { color: 0xc9c2cc, strength: 2.6 },
        lamp: { color: 0xe6dedf, strength: 1.35 },
    },
    walls: {
        pieces: [
            { file: 'wetfield/wallRose', weight: 10 },
            { file: 'wetfield/wallSage', weight: 8, inRow: 2 },
            { file: 'wetfield/wallShutter', weight: 5, inRow: 2 },
            { file: 'wetfield/wallShutterStuck', weight: 2, inRow: 1 },
            { file: 'wetfield/wallShop', weight: 16, cells: 2, apart: 7, facesCamera: true },
            {
                ...{ file: 'wetfield/wallNeonPink', weight: 9, cells: 2, apart: 30 },
                ...{ facesCamera: true, light: neon(PINK, 16, 10) },
            },
            {
                ...{ file: 'wetfield/wallNeonMint', weight: 9, cells: 2, apart: 30 },
                ...{ facesCamera: true, light: neon(MINT, 12, 10) },
            },
        ],
        repeat: 0.35,
        top: { edge: 0x3a2c38, back: 0x120e16 },
        shade: 0x3b3336,
    },
    ground: {
        surface: 'stone',
        slabs: { width: 2, depth: 2, colors: [0x7b7072, 0x6b706e], stagger: 0 },
        cuts: { share: 0.22, contrast: 0.22 },
        shards: { width: 5.5, contrast: 0.42 },
        border: { color: 0x534e50, width: 1 },
        growth: { color: 0x4a5a30, glow: 0.08 },
        wet: 0.62,
    },
    water: {
        color: 0x05080b,
        scum: { color: 0x8a9a3a, share: 0.3 },
        edge: {
            pieces: [
                { file: 'wetfield/poolEdge', weight: 10 },
                { file: 'wetfield/poolEdgeGrown', weight: 5, inRow: 1 },
                {
                    ...{ file: 'wetfield/poolNeonPink', weight: 10, cells: 2, apart: 13 },
                    light: neon(PINK, 10, 9),
                },
                {
                    ...{ file: 'wetfield/poolNeonMint', weight: 10, cells: 2, apart: 13 },
                    light: neon(MINT, 8, 9),
                },
            ],
            repeat: 0.2,
        },
        glass: { color: 0x9fd8d0, bottom: 0.14, top: 0.95, behind: 0.075 },
    },
    props: {
        pillars: ['columnPink', 'columnMint'],
        wayLamp: 'signpostWay',
        sideLamp: 'signpostSide',
        growth: 'bloomGrowth',
        corners: ['fallenBags', 'fallenPalm'],
    },
} as const satisfies TilesetDef;

const FIGURES = ['mannequinWaiting', 'mannequinListening', 'mannequinLonging'];

export const wetfield = {
    tileset,
    rooms: [
        { drawn: rooms.entrance, weight: 1 },
        { drawn: rooms.promenade, weight: 1, rule: 'once' },
        { drawn: rooms.trolleyBay, weight: 1, rule: 'once' },
        { drawn: rooms.foodCourt, weight: 1, rule: 'once' },
        { drawn: rooms.atrium, weight: 1, rule: { at: 3 } },
        { drawn: rooms.landing, weight: 1, rule: { at: 5 } },
        { drawn: rooms.fountainCourt, weight: 1 },
        { drawn: rooms.boutique, weight: 1, rule: 'beside' },
        { drawn: rooms.showroom, weight: 1, rule: 'beside' },
        { drawn: rooms.teaWindow, weight: 1, rule: 'alwaysBeside' },
        { drawn: rooms.teaParlor, weight: 0.4 },
    ],
    layout: {
        path: 7,
        branches: [3, 5],
        loops: 0,
        fights: 9,
        sides: [3, 6],
        room: [6, 9],
        end: 11,
    },
    pieces: [
        ...(['Waiting', 'Listening', 'Longing'] as const).map(
            (pose) =>
                ({
                    ...{ name: `Mannequin, ${pose.toLowerCase()}`, columns: 1, rows: 1 },
                    piece: { prop: `mannequin${pose}`, fills: 'spot', turn: 'end' },
                }) as const,
        ),
        { name: 'Grate, round', columns: 1, rows: 1, piece: { prop: 'grateRound', fills: 'spot' } },
        { name: 'Grate, star', columns: 1, rows: 1, piece: { prop: 'grateStar', fills: 'spot' } },
        { name: 'Planter', columns: 1, rows: 1, piece: { prop: 'planter', fills: 'cell' } },
        {
            name: 'Clothes rack',
            columns: 2,
            rows: 1,
            piece: { prop: 'clothesRack', fills: 'block' },
        },
        {
            name: 'Parked trolleys',
            columns: 3,
            rows: 1,
            piece: { prop: 'parkedTrolleys', fills: 'cell' },
        },
        {
            name: 'Last trolleys',
            columns: 1,
            rows: 1,
            piece: { prop: 'parkedTrolleysEnd', fills: 'cell' },
        },
        { name: 'Tables', columns: 2, rows: 2, piece: { prop: 'tableIsland', fills: 'block' } },
        { name: 'Counter', columns: 2, rows: 1, piece: { prop: 'counter', fills: 'cell' } },
        { name: 'Low window', columns: 2, rows: 1, piece: { prop: 'glassFront', fills: 'cell' } },
        { name: 'Bench', columns: 2, rows: 1, piece: { prop: 'shopBench', fills: 'block' } },
        ...(
            [
                ['Stairs into the water', 'escalator', 2, 3, Math.PI],
                ['Narrow stairs into the water', 'escalatorNarrow', 1, 2, 0],
                ['Moonlight', 'moonlight', 2, 1, 0],
                ['Palm, upside down', 'upsideDownPalm', 1, 1, 0],
                ['Fountain', 'dryFountain', 5, 3, 0],
            ] as const
        ).map(
            ([name, prop, columns, rows, turn]) =>
                ({
                    ...{ name, columns, rows },
                    piece: { prop, fills: 'block', turn, ground: 'water' },
                }) as const,
        ),
        {
            name: 'Stairs into the air',
            columns: 2,
            rows: 2,
            piece: { prop: 'escalatorToNowhere', fills: 'block' },
        },
        {
            name: 'Sign of the mall',
            columns: 4,
            rows: 1,
            piece: { prop: 'mallSign', fills: 'block' },
        },
        { name: 'Tea window', columns: 4, rows: 1, piece: { prop: 'teaWindow', fills: 'block' } },
    ],
    monsters: [
        [
            { kind: 'browser', role: 'melee', standsAmong: FIGURES },
            { kind: 'doorbuster', role: 'melee', standsAmong: FIGURES, standsOn: 'figureStand' },
            { kind: 'vendling', role: 'ranged' },
        ],
        // Two lanes should rarely cross.
        [{ kind: 'stray', role: 'melee', isAlone: true }],
        [],
        [{ kind: 'floorModel', role: 'melee' }],
    ],
    boss: 'fountainDiva',
    // She would get faster than her song, or lightning would strike off its beat.
    bossNever: ['frenzied', 'stormbound'],
    victory: 'The show is over, and somebody claps',
    opens: 'byChance',
} as const satisfies PlaceDef;
