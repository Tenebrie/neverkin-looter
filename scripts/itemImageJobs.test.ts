import { describe, expect, it } from 'vitest';
import type { ItemDef } from '../src/sim/items.ts';
import type { ImageStyle } from './imageStyles.ts';
import {
    findKeptImage,
    getImagePrompt,
    getImageSize,
    nameImageRun,
    pickImageItems,
    planImageJobs,
} from './itemImageJobs.ts';

const makeItem = (shape: string[], alt?: string): ItemDef => ({
    name: `Test ${shape.join('/')}`,
    icon: 'M0 0 Z',
    wornOn: 'hands',
    shape,
    ...(alt === undefined ? {} : { image: { alt } }),
});

const items: Record<string, ItemDef> = {
    plain: makeItem(['#']),
    mitten: makeItem(['#'], 'A mitten.'),
    rod: makeItem(['#', '#'], 'A rod.'),
    boot: makeItem(['#.', '##'], 'A boot.'),
};

const style: ImageStyle = { model: 'flux2-klein-4b', prefix: 'Painted.', suffix: 'Alone.' };

describe('pickImageItems', () => {
    it('picks every item with an alt when none are named', () => {
        expect(pickImageItems(items, [])).toEqual(['mitten', 'rod', 'boot']);
    });

    it('picks those named, in the order named', () => {
        expect(pickImageItems(items, ['boot', 'mitten'])).toEqual(['boot', 'mitten']);
    });

    it('refuses unknown items and items without an alt', () => {
        expect(() => pickImageItems(items, ['mitten', 'sock'])).toThrow('Unknown item kinds: sock');
        expect(() => pickImageItems(items, ['plain'])).toThrow('No image alt for plain');
    });
});

describe('getImageSize', () => {
    it('makes a square of a single cell, and of a square box with free cells', () => {
        expect(getImageSize(['#'], 768)).toEqual({ width: 768, height: 768 });
        expect(getImageSize(['#.', '##'], 768)).toEqual({ width: 768, height: 768 });
    });

    it('gives the long side the size, and the other the aspect of the shape, in blocks of 16', () => {
        expect(getImageSize(['##'], 768)).toEqual({ width: 768, height: 384 });
        expect(getImageSize(['#', '#'], 768)).toEqual({ width: 384, height: 768 });
        expect(getImageSize(['##', '##', '##'], 512)).toEqual({ width: 336, height: 512 });
        expect(getImageSize(['###'], 100)).toEqual({ width: 96, height: 32 });
    });
});

describe('planImageJobs', () => {
    it('gives each item one job for each seed, from 1 up', () => {
        const jobs = planImageJobs(items, ['rod', 'mitten'], style, 2, 768);
        expect(jobs.map(({ kind, seed }) => `${kind}${seed}`)).toEqual([
            'rod1',
            'rod2',
            'mitten1',
            'mitten2',
        ]);
        expect(jobs[0]).toEqual({
            kind: 'rod',
            name: 'Test #/#',
            seed: 1,
            prompt: 'Painted. A rod. Alone.',
            width: 384,
            height: 768,
            cells: { width: 1, height: 2 },
            raw: 'rod-1.png',
            cutout: 'rod-1.webp',
        });
    });

    it('leaves out an empty prefix', () => {
        const item = items['mitten'];
        if (!item) throw new Error('No mitten');
        expect(getImagePrompt(item, { ...style, prefix: '' })).toBe('A mitten. Alone.');
    });

    it('puts the look of its outfit before its alt', () => {
        const item = { ...makeItem(['#']), image: { alt: 'A mitten.', look: 'Red wool.' } };
        expect(getImagePrompt(item, style)).toBe('Painted. Red wool. A mitten. Alone.');
    });
});

describe('nameImageRun', () => {
    it('names the folder after the local time and the style', () => {
        expect(nameImageRun(new Date(2026, 11, 21, 9, 5, 3), 'heroicCover')).toBe(
            '2026-12-21_09-05-03-heroicCover',
        );
    });
});

describe('findKeptImage', () => {
    const run = { style: 'inkWash', jobs: planImageJobs(items, ['rod', 'boot'], style, 2, 512) };

    it('finds the cut-out of a kind and seed, and what its item gains', () => {
        expect(findKeptImage(run, 'boot-2')).toEqual({
            kind: 'boot',
            cutout: 'boot-2.webp',
            image: { style: 'inkWash', seed: 2, size: 512 },
        });
    });

    it('leaves out the default size, also when only the jobs have it', () => {
        const jobs = planImageJobs(items, ['rod'], style, 1, 768);
        expect(findKeptImage({ style: 'inkWash', size: 768, jobs }, 'rod-1').image).toEqual({
            style: 'inkWash',
            seed: 1,
        });
        expect(findKeptImage({ style: 'inkWash', jobs }, 'rod-1').image).toEqual({
            style: 'inkWash',
            seed: 1,
        });
    });

    it('refuses a picture that the run has not, and says which it has', () => {
        expect(() => findKeptImage(run, 'rod-3')).toThrow(
            'No rod-3 in this run. It has rod-1, rod-2, boot-1, boot-2',
        );
    });
});
