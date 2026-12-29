import { describe, expect, it } from 'vitest';
import type { PlaceMood } from './mood.ts';
import { getRiftMood, nameRiftPlace } from './mood.ts';
import type { TilesetDef } from './tileset.ts';

const defineMood = (name: string): PlaceMood => ({
    ...{ name, shade: 0x101010, light: 0xf0f0f0, purity: 1, contrast: 1 },
});
const plain = {
    walls: { pieces: [], height: 1, color: 0 },
    ground: { color: 0 },
    props: { pillars: ['a'], wayLamp: 'a', sideLamp: 'a', growth: 'a', corners: ['a'] },
} as unknown as TilesetDef;
const moods = { calm: defineMood('Calm'), wild: defineMood('Wild') };
const content = { tilesets: { cave: { ...plain, name: 'Cave', moods }, bare: plain } };

describe('the mood of a rift', () => {
    it('is its own, or else the first of its place', () => {
        expect(getRiftMood(content, { tileset: 'cave', mood: 'wild' })).toBe(moods.wild);
        expect(getRiftMood(content, { tileset: 'cave' })).toBe(moods.calm);
        expect(getRiftMood(content, { tileset: 'cave', mood: 'toString' })).toBe(moods.calm);
    });

    it('is missing where a place has none', () => {
        expect(getRiftMood(content, { tileset: 'bare', mood: 'wild' })).toBeUndefined();
        expect(getRiftMood(content, {})).toBeUndefined();
    });

    it('goes before the name of the place', () => {
        expect(nameRiftPlace(content, { tileset: 'cave', mood: 'wild' })).toBe('Wild Cave');
        expect(nameRiftPlace(content, { tileset: 'bare' })).toBeUndefined();
    });
});
