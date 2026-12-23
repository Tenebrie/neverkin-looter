import { expect, it } from 'vitest';
import { createTurns } from './turns.ts';

const draw = (fps: number, seconds = 1) => {
    const turns = createTurns(4, 60);
    turns.take(0);
    return Array.from({ length: fps * seconds }, () => turns.take(1 / fps));
};

it('draws everything at first, and again when asked to', () => {
    const turns = createTurns(4, 60);
    expect(turns.take(0)).toEqual([0, 1, 2, 3]);
    expect(turns.take(0)).toEqual([]);
    turns.restart();
    expect(turns.take(0)).toHaveLength(4);
});

it('draws all of it in every frame of a slow screen, and spreads it over those of a fast one', () => {
    expect(draw(60).every((frame) => frame.length === 4)).toBe(true);
    expect(draw(30).every((frame) => frame.length === 4)).toBe(true);
    expect(draw(240).every((frame) => frame.length === 1)).toBe(true);
    expect(Math.max(...draw(165).map(({ length }) => length))).toBe(2);
});

it.each([144, 165, 240])('draws each part 60 times a second at %i Hz', (fps) => {
    const all = draw(fps, 2).flat();
    for (let part = 0; part < 4; part++) {
        const count = all.filter((other) => other === part).length;
        expect(Math.abs(count - 120)).toBeLessThanOrEqual(1);
    }
});
