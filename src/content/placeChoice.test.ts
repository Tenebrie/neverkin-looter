import { describe, expect, it } from 'vitest';
import { createRng } from '../sim/rng.ts';
import { choosePlace } from './placeChoice.ts';

const PLACES = ['harbour', 'mall', 'forest'] as const;
const seeds = Array.from({ length: 60 }, (_, seed) => seed);

/** Where this many rifts in a row are. */
function playRifts(seed: number, count: number, places: readonly [string, ...string[]] = PLACES) {
    const rng = createRng(seed);
    const were: string[] = [];
    for (let index = 0; index < count; index++) {
        const seen = [...new Set(were.toReversed())].reverse();
        were.push(choosePlace(rng, places, seen));
    }
    return were;
}

describe('the place of a rift', () => {
    it('is each one once at first, in any order', () => {
        const orders = seeds.map((seed) => playRifts(seed, PLACES.length));
        for (const order of orders) expect([...order].sort()).toEqual([...PLACES].sort());
        expect(new Set(orders.map((order) => order.join())).size).toBe(6);
    });

    it('is never the same twice in a row, and any other after that', () => {
        const pairs = new Set<string>();
        for (const seed of seeds) {
            const were = playRifts(seed, 20);
            for (const [index, name] of were.entries()) {
                expect(name).not.toBe(were[index - 1]);
                if (index > PLACES.length) pairs.add(`${were[index - 1]} ${name}`);
            }
        }
        expect(pairs.size).toBe(6);
    });

    it('is always the same if there is only one, also after others that are gone', () => {
        expect(playRifts(1, 3, ['harbour'])).toEqual(['harbour', 'harbour', 'harbour']);
        expect(choosePlace(createRng(1), ['harbour'], ['forest', 'harbour'])).toBe('harbour');
    });

    it('takes one number of the world’s chance, whatever was seen', () => {
        const [some, none] = [createRng(5), createRng(5)];
        choosePlace(some, PLACES, ['mall']);
        choosePlace(none, PLACES, []);
        expect(some).toEqual(none);
    });
});
