import { describe, expect, it } from 'vitest';
import { MOST_TINT, SURFACES } from '../src/client/render/three/surfaces.ts';
import { paintSurface } from './surfacePainting.ts';

const SIZE = 64;

describe.each(SURFACES)('the surface %s', (name) => {
    const { color, relief } = paintSurface(name, SIZE);
    /** How different two columns or rows are, on average. */
    const compare = (pixels: Uint8Array, [a, b]: [number, number], isRow: boolean) => {
        let sum = 0;
        for (let i = 0; i < SIZE; i++)
            for (let channel = 0; channel < 3; channel++) {
                const at = (line: number) => (isRow ? line * SIZE + i : i * SIZE + line) * 3;
                sum += Math.abs((pixels[at(a) + channel] ?? 0) - (pixels[at(b) + channel] ?? 0));
            }
        return sum / SIZE / 3;
    };

    it('repeats without a seam', () => {
        for (const pixels of [color, relief])
            for (const isRow of [true, false]) {
                const steps = Array.from({ length: SIZE - 1 }, (_, i) =>
                    compare(pixels, [i, i + 1], isRow),
                );
                const seam = compare(pixels, [SIZE - 1, 0], isRow);
                expect(seam).toBeLessThanOrEqual(Math.max(...steps));
            }
    });

    it('leaves the colours of a kit as bright as they are, on average', () => {
        const average = color.reduce((sum, value) => sum + value, 0) / color.length / 255;
        expect(average * MOST_TINT).toBeCloseTo(1, 1);
    });

    it('leans to no side as a whole', () => {
        for (const channel of [0, 1]) {
            const values = relief.filter((_, i) => i % 3 === channel);
            const average = values.reduce((sum, value) => sum + value, 0) / values.length;
            expect(Math.abs(average - 127.5)).toBeLessThan(3);
        }
    });

    it('is the same every time', () => {
        expect(paintSurface(name, SIZE).color).toEqual(color);
    });
});
