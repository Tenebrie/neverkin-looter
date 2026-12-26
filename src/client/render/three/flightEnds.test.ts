import { expect, test } from 'vitest';
import { getBodyLeft, getBurst, getEmission, getLightLeft } from './flightEnds.ts';

const end = (how: 'spent' | 'landed', seconds: number) => ({ how, seconds, part: 1 });

test('what flies is all there', () => {
    expect([getBodyLeft(), getLightLeft(), getEmission(), getBurst()]).toEqual([1, 1, 1, 0]);
});

test('what is spent goes out slowly, without a flash', () => {
    expect(getBodyLeft(end('spent', 0))).toBe(1);
    expect(getBodyLeft(end('spent', 0.15))).toBeGreaterThan(0.3);
    expect(getBodyLeft(end('spent', 0.4))).toBe(0);
    expect(getEmission(end('spent', 0.15))).toBeGreaterThan(0);
    expect(getBurst(end('spent', 0))).toBe(0);
});

test('what lands bursts at once, and its flash outlives the body', () => {
    expect(getBurst(end('landed', 0))).toBe(1);
    expect(getBodyLeft(end('landed', 0))).toBe(1);
    expect(getBodyLeft(end('landed', 0.11))).toBe(0);
    expect(getBurst(end('landed', 0.11))).toBeGreaterThan(0);
    expect(getEmission(end('landed', 0))).toBe(0);
});
