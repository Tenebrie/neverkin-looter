import { expect, it } from 'vitest';
import { findPlainRoughness } from './surfacePictures.ts';

/** Pixels of a picture with these numbers for how rough they are. */
const createLook = (...rough: number[]) =>
    Uint8Array.from(rough.flatMap((value) => [200, 100, 50, value]));

it('knows how rough a surface is where it is whole, whatever its rust or its tears are like', () => {
    expect(findPlainRoughness(createLook(102, 102, 102, 240, 250))).toBe(0.4);
    expect(findPlainRoughness(createLook(250, 102, 0, 102, 102))).toBe(0.4);
});
