import { expect, it } from 'vitest';
import { createRng } from '../sim/rng.ts';
import { places } from './allPlaces.ts';
import { rift } from './riftContent.ts';

const seeds = Array.from({ length: 60 }, (_, seed) => seed);
const open = (seed: number) =>
    rift.generate(createRng(seed), 1, 1, { seen: [], asked: 'longWaltz' });

it('leans to the left in every room, so that none is ever turned', () => {
    for (const choice of places.longWaltz.rooms) expect(choice.drawn.turns).toBe('fixed');
});

it('has the staircase, and the piano with its one window and its one chair, once in every rift', () => {
    for (const seed of seeds) {
        const { props } = open(seed);
        const count = (kind: string) => props.filter((prop) => prop.kind === kind).length;
        expect([count('grandStaircase'), count('grandPiano'), count('greatWindow')]).toEqual([
            1, 1, 1,
        ]);
    }
});

it('is only where somebody asks for it, as it is unfinished', () => {
    const drawn = seeds.map((seed) => rift.generate(createRng(seed), 1, 1, { seen: [] }).tileset);
    expect(drawn).not.toContain('longWaltz');
});
