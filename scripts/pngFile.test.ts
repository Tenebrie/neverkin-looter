import { inflateSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { encodePng } from './pngFile.ts';

it('writes what it is given, row by row', () => {
    const pixels = Uint8Array.from({ length: 12 }, (_, i) => (i * 67) % 256);
    const png = encodePng(pixels, 2);

    expect(png.toString('latin1', 1, 4)).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2, 2]);
    const start = png.indexOf('IDAT', 0, 'latin1');
    const rows = inflateSync(png.subarray(start + 4, start + 4 + png.readUInt32BE(start - 4)));
    const [first, second] = [[...rows.subarray(1, 7)], [...rows.subarray(8, 14)]];
    expect(first).toEqual([...pixels.subarray(0, 6)]);
    // Told by what it adds to the row above.
    expect([rows[7], ...second.map((value, i) => (value + (first[i] ?? 0)) % 256)]).toEqual([
        2,
        ...pixels.subarray(6),
    ]);
});
