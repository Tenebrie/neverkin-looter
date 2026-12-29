import { expect, it } from 'vitest';
import { content } from '../src/content/gameContent.ts';
import { findPlacedFights } from './placedFights.ts';
import { findSurfaceFights } from './surfaceFights.ts';

/** Decks whose seams and stalls lie as high as their boards in a few places, which nobody has set apart yet. */
const KNOWN = [
    'marketDeck and marketStallParts',
    'homeDeck and shortSeam',
    'ferryDeck and longSeam',
    'marketDeck and longSeam',
];

/** Two floors of a square metre each, which face up. */
const createFloors = (heights: [number, number][], owners?: number[]) => ({
    positions: heights.flatMap(([west, east]) => [0, west, 0, 0, west, 1, 1, east, 0]),
    colors: heights.flatMap((_, index) => (index === 0 ? [0.2, 0.2, 0.2] : [0.8, 0.3, 0.2])),
    ...(owners && { owners }),
});

it('finds two that are apart at their corners and cross in between', () => {
    const crossing = createFloors([
        [0, 0],
        [-0.004, 0.004],
    ]);
    expect(findSurfaceFights(crossing)).toHaveLength(1);
    const above = createFloors([
        [0, 0],
        [0.004, 0.008],
    ]);
    expect(findSurfaceFights(above)).toEqual([]);
});

it('compares only different models if it knows whose the surfaces are', () => {
    const heights: [number, number][] = [
        [0, 0],
        [0, 0],
    ];
    expect(findSurfaceFights(createFloors(heights, [0, 1]))).toHaveLength(1);
    expect(findSurfaceFights(createFloors(heights, [0, 0]))).toEqual([]);
});

// Each may be fine alone. A stain on the square's deck once lay as high as the ring that the conduit paints on it.
it('has nothing in town that flickers against what stands next to it', () => {
    expect(content.room.props.length).toBeGreaterThan(50);
    const found = findPlacedFights(content)
        .filter(({ kinds }) => !KNOWN.includes(kinds.join(' and ')))
        .map(
            ({ kinds, at }) =>
                `${kinds.join(' and ')} at ${at.map((v) => v.toFixed(2)).join(', ')}`,
        );
    expect(found).toEqual([]);
});
