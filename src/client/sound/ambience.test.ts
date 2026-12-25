import { expect, it } from 'vitest';
import { createAmbience, createWaterFinder, getDepth } from './ambience.ts';
import { mixAmbience } from './ambienceLayers.ts';

const deck = { position: { x: 0, y: 0 }, width: 30, depth: 30, surface: 'wood' } as const;
const room = { width: 60, height: 60, decks: [deck] };
const dungeon = {
    ...{ origin: { x: 1000, y: 1000 }, cell: 10, rows: ['....'], entrance: { x: 1000, y: 1005 } },
};
const rift = { dungeon, boss: { id: 1, home: { x: 1040, y: 1005 } } };

it('hears more water the closer it is to the edge of the decks', () => {
    const find = createWaterFinder(room);
    const [middle, near, edge, corner] = [0, 10, 14.7]
        .map((x) => find({ x, y: 0 }))
        .concat(find({ x: 14.7, y: 14.7 })) as [number, number, number, number];
    expect(middle).toBe(0);
    expect(near).toBeGreaterThan(middle);
    expect(edge).toBeGreaterThan(near);
    expect(corner).toBeGreaterThanOrEqual(edge);
    expect(corner).toBeLessThanOrEqual(1);
    expect(createWaterFinder({ width: 9, height: 9 })({ x: 0, y: 0 })).toBe(0);
});

it('knows how close a boss is', () => {
    expect(getDepth(rift, { x: 1000, y: 1005 })).toBe(0);
    expect(getDepth(rift, { x: 1020, y: 1005 })).toBeCloseTo(0.5);
    expect(getDepth(rift, { x: 1040, y: 1005 })).toBe(1);
    expect(getDepth({ dungeon }, { x: 1040, y: 1005 })).toBe(0);
});

it('mixes layers that grow with what is around, and that come and go', () => {
    const grows = { with: 'water', from: 0.5 } as const;
    const layers = [
        { sound: 'ambience-base', loudness: 0 },
        { sound: 'ambience-sea', loudness: 0, grows },
        { sound: 'ambience-wind', loudness: 0, swells: 10 },
    ] as const;
    const mix = (water: number, time: number) => [
        ...mixAmbience(layers, { water, inland: 1 - water, depth: 0 }, time).values(),
    ];
    expect(mix(0, 0)).toEqual([1, 0.5, 0]);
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
