import { expect, it } from 'vitest';
import { createAmbience, createWaterFinder, getDepth } from './ambience.ts';
import { AMBIENCE_LAYERS, mixAmbience } from './ambienceLayers.ts';

const deck = { position: { x: 0, y: 0 }, width: 30, depth: 30, surface: 'wood' } as const;
const room = { width: 60, height: 60, decks: [deck] };
const dungeon = {
    ...{ origin: { x: 1000, y: 1000 }, cell: 10, rows: ['....'], entrance: { x: 1000, y: 1005 } },
};
const rift = { dungeon, boss: { id: 1, home: { x: 1040, y: 1005 } } };

it('hears more water the closer it is, from far away and without a jump', () => {
    const find = createWaterFinder(room);
    const way = Array.from({ length: 59 }, (_, index) => find({ x: index / 4, y: 0 }));
    expect(way[0]).toBeLessThan(0.25);
    expect(way.at(-1)).toBeGreaterThan(0.9);
    for (const [index, water] of way.entries()) {
        const before = way[index - 1] ?? water;
        expect(water).toBeGreaterThanOrEqual(before - 0.001);
        // Of the 7 dB that the ripples have in town, this is less than anyone hears.
        expect(water - before).toBeLessThan(0.09);
    }
    expect(createWaterFinder({ width: 9, height: 9 })({ x: 0, y: 0 })).toBe(0);
});

it('knows how close a boss is', () => {
    expect(getDepth(rift, { x: 1000, y: 1005 })).toBe(0);
    expect(getDepth(rift, { x: 1020, y: 1005 })).toBeCloseTo(0.5);
    expect(getDepth(rift, { x: 1040, y: 1005 })).toBe(1);
    expect(getDepth({ dungeon }, { x: 1040, y: 1005 })).toBe(0);
});

it('mixes layers that grow with what is around, and that come and go', () => {
    const grows = { with: 'water', quieter: 20 } as const;
    const layers = [
        { sound: 'ambience-base', loudness: 0 },
        { sound: 'ambience-sea', loudness: 0, grows },
        { sound: 'ambience-wind', loudness: 0, swells: 10 },
    ] as const;
    const mix = (water: number, time: number) => [
        ...mixAmbience(layers, { water, inland: 1 - water, depth: 0 }, time).values(),
    ];
    expect(mix(0, 0)).toEqual([1, 0.1, 0]);
    expect(mix(1, 5)).toEqual([1, 1, 1]);
});

it('changes with the place, and is silent where nothing says otherwise', () => {
    let loops: string[] = [];
    const content = {
        room: { ...room, ambience: 'harbourTown' },
        tilesets: { quiet: {}, sunken: { ambience: 'sunkenHarbour' } },
    } as unknown as Parameters<typeof createAmbience>[0];
    const ambience = createAmbience(content, (wanted) => (loops = [...wanted.keys()]));
    ambience.update(null, { x: 0, y: 0 }, 1);
    expect(loops).toContain('ambience-waterRipple');
    // An open rift changes nothing in town.
    ambience.update({ ...rift, tileset: 'sunken' }, { x: 0, y: 0 }, 2);
    expect(loops).toContain('ambience-waterRipple');
    ambience.update({ ...rift, tileset: 'sunken' }, { x: 1010, y: 1005 }, 3);
    expect(loops).toContain('ambience-caveRumble');
    expect(loops).not.toContain('ambience-waterRipple');
    ambience.update({ ...rift, tileset: 'quiet' }, { x: 1010, y: 1005 }, 4);
    expect(loops).toEqual([]);
});

it('sounds like training there, and not like the place it looks like', () => {
    let loops: string[] = [];
    const content = {
        room,
        tilesets: { sunken: { ambience: 'sunkenHarbour' } },
        rift: { training: { ambience: 'trainingHall' } },
    } as unknown as Parameters<typeof createAmbience>[0];
    const ambience = createAmbience(content, (wanted) => (loops = [...wanted.keys()]));
    ambience.update(
        { dungeon, tileset: 'sunken', training: { pens: [] } },
        { x: 1010, y: 1005 },
        1,
    );
    expect(loops).toEqual(['ambience-caveRumble']);
});

it('has quieter water in town than at first: 40% of it at an edge, and 20% away from it', () => {
    const measure = (water: number) => {
        const mix = mixAmbience(
            AMBIENCE_LAYERS.harbourTown,
            { water, inland: 1 - water, depth: 0 },
            0,
        );
        return Math.hypot(mix.get('ambience-waterRipple') ?? 0, mix.get('ambience-waterHull') ?? 0);
    };
    const first = Math.hypot(10 ** (-13 / 20), 10 ** (-14 / 20));
    expect(measure(1) / first).toBeCloseTo(0.4, 1);
    expect(measure(0) / first).toBeCloseTo(0.2, 1);
});

it('hears what hums, louder the closer it is, and only where we are', () => {
    let loops: ReadonlyMap<string, number> = new Map();
    const fire = (x: number, y: number) => ({ kind: 'fire', position: { x, y } });
    const content = {
        room: { ...room, props: [fire(0, 0), fire(30, 0)], entities: [] },
        props: { fire: { hum: 'fire' } },
    } as unknown as Parameters<typeof createAmbience>[0];
    const ambience = createAmbience(content, (wanted) => (loops = wanted));
    let time = 0;
    const hear = (x: number, inside: Parameters<typeof ambience.update>[0] = null, y = 0) => {
        ambience.update(inside, { x, y }, ++time);
        return loops.get('ambience-fireplace') ?? 0;
    };
    const [beside, near, away] = [hear(1), hear(6), hear(15)];
    expect(beside).toBeGreaterThan(near * 2);
    expect(near).toBeGreaterThan(0);
    expect(away).toBe(0);
    expect(hear(29)).toBeCloseTo(beside);
    const burning = { ...rift, props: [fire(1010, 1005)] };
    expect(hear(1010, burning, 1005)).toBeCloseTo(beside);
    expect(hear(1010, rift, 1005)).toBe(0);
});
