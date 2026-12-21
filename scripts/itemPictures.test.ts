// The pictures that `npm run images -- --keep` put in the game, against the items that show them.
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ITEM_PICTURE_FOLDER } from '../src/client/itemPictures.ts';
import { items } from '../src/content/allItems.ts';
import { imageStyles } from './imageStyles.ts';

const folder = resolve('public', ITEM_PICTURE_FOLDER);
const files = readdirSync(folder).filter((file) => !file.startsWith('.'));
const pictured = Object.entries(items).filter(([, def]) => def.image?.seed !== undefined);

describe('item pictures', () => {
    it('has a file for every item with a seed, and an item for every file', () => {
        expect(files.toSorted()).toEqual(pictured.map(([kind]) => `${kind}.webp`).toSorted());
    });

    it('gives a picture both a style that exists and a seed', () => {
        for (const [kind, { image }] of Object.entries(items)) {
            if (image?.style === undefined && image?.seed === undefined) continue;
            expect(image.style, kind).toBeOneOf(Object.keys(imageStyles));
            expect(image.seed, kind).toBeTypeOf('number');
        }
    });
});
