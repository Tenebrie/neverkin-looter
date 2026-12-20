import { expect, it } from 'vitest';
import { isOpen } from '../sim/dungeon.ts';
import { createRng } from '../sim/rng.ts';
import { rift } from './riftContent.ts';

it.each(Array.from({ length: 40 }, (_, seed) => seed))(
    'puts everything in a rift on open floor (seed %i)',
    (seed) => {
        const { dungeon, objects, monsters, boss } = rift.generate(createRng(seed), 1);
        const misplaced = [...objects, ...monsters, boss].filter(
            ({ kind, position }) => kind !== 'pillar' && !isOpen(dungeon, position),
        );
        expect(misplaced).toEqual([]);
        expect(objects.some(({ kind }) => kind === 'wayTorch')).toBe(true);
    },
);
