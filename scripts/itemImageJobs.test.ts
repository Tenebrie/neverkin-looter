import { describe, expect, it } from 'vitest';
import type { ItemDef, PictureSeed } from '../src/sim/items.ts';
import type { ImageStyle } from './imageStyles.ts';
import type { ImageJob } from './itemImageJobs.ts';
import {
    findKeptImage,
    findPictureSources,
    getImagePrompt,
    getImageSize,
    nameImageRun,
    pickImageItems,
    planImageJobs,
    planSpareJobs,
    summarizeImageRun,
} from './itemImageJobs.ts';

const makeItem = (shape: string[], alt?: string): ItemDef => ({
    name: `Test ${shape.join('/')}`,
    icon: 'M0 0 Z',
    // Not a slot that has a view.
    wornOn: 'pocket',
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

    it('counts the seeds from the first seed', () => {
        const jobs = planImageJobs(items, ['rod', 'mitten'], style, 2, 768, 5);
        expect(jobs.map(({ kind, seed }) => `${kind}${seed}`)).toEqual([
            'rod5',
            'rod6',
            'mitten5',
            'mitten6',
        ]);
        expect(jobs[1]).toMatchObject({ raw: 'rod-6.png', cutout: 'rod-6.webp' });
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

describe('planSpareJobs', () => {
    it('gives each item two spares, with the seeds after the last one planned', () => {
        const spares = planSpareJobs(items, ['rod', 'mitten'], style, 3, 768, 4);
        expect(spares.map(({ kind, seed }) => `${kind}${seed}`)).toEqual([
            'rod7',
            'rod8',
            'mitten7',
            'mitten8',
        ]);
        expect(spares[0]).toEqual(planImageJobs(items, ['rod'], style, 1, 768, 7)[0]);
    });

    it('counts from seed 1 when no first seed is given', () => {
        const spares = planSpareJobs(items, ['boot'], style, 1, 512);
        expect(spares.map(({ seed }) => seed)).toEqual([2, 3]);
    });
});

describe('summarizeImageRun', () => {
    const drawn = (
        job: ImageJob,
        black: boolean,
        before: [number, number],
        after: [number, number],
    ): ImageJob => ({
        ...job,
        black,
        nanWarning: false,
        memory: {
            before: { free: before[0], swap: before[1] },
            after: { free: after[0], swap: after[1] },
        },
    });
    const [rod1, rod2] = planImageJobs(items, ['rod'], style, 2, 768);
    const [rod3, rod4] = planSpareJobs(items, ['rod'], style, 2, 768);
    const [boot1] = planImageJobs(items, ['boot'], style, 1, 768);
    const [boot2, boot3] = planSpareJobs(items, ['boot'], style, 1, 768);
    if (!(rod1 && rod2 && rod3 && rod4 && boot1 && boot2 && boot3)) throw new Error('No jobs');

    it('says which seeds came out black, and the least free memory and most swap', () => {
        const jobs = [
            drawn(rod1, true, [12.5, 0], [9.25, 0.5]),
            drawn(rod3, false, [11, 0.5], [10, 0.25]),
            drawn(rod2, true, [10.5, 0], [10, 0]),
            drawn(rod4, false, [10, 0], [10, 0]),
            drawn(boot1, false, [10, 0], [9.5, 0]),
        ];
        expect(summarizeImageRun(jobs)).toBe(
            'Black: rod seeds 1 and 2. Least free memory 9.3 GB, most swap used 0.5 GB.',
        );
    });

    it('names the items left without a good picture', () => {
        const jobs = [
            drawn(rod1, false, [12, 0], [12, 0]),
            drawn(boot1, true, [12, 0], [12, 0]),
            drawn(boot2, true, [12, 0], [12, 0]),
            drawn(boot3, true, [12, 0], [11, 1.25]),
        ];
        expect(summarizeImageRun(jobs)).toBe(
            'Black: boot seeds 1, 2 and 3. No good picture of boot. Least free memory 11.0 GB, most swap used 1.3 GB.',
        );
    });

    it('says so when none came out black, and nothing when none were drawn', () => {
        expect(summarizeImageRun([drawn(rod1, false, [8, 0], [7.96, 0])])).toBe(
            'No black images. Least free memory 8.0 GB, most swap used 0.0 GB.',
        );
        expect(summarizeImageRun([rod1, rod2])).toBeUndefined();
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

    it('says of a picture drawn on the PC that its seed is from there', () => {
        const pcRun = { ...run, on: 'pc' as const };
        expect(findKeptImage(pcRun, 'boot-2').image).toEqual({
            style: 'inkWash',
            seed: { pc: 2 },
            size: 512,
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

    it('refuses a picture that came out black', () => {
        const [rod1, rod2] = planImageJobs(items, ['rod'], style, 2, 512);
        if (!(rod1 && rod2)) throw new Error('No jobs');
        const blackRun = { style: 'inkWash', jobs: [{ ...rod1, black: true }, rod2] };
        expect(() => findKeptImage(blackRun, 'rod-1')).toThrow(
            'rod-1 came out black, so it has no cut-out to keep.',
        );
        expect(findKeptImage(blackRun, 'rod-2').cutout).toBe('rod-2.webp');
    });

    it('refuses a picture that the run has not, and says which it has', () => {
        expect(() => findKeptImage(run, 'rod-3')).toThrow(
            'No rod-3 in this run. It has rod-1, rod-2, boot-1, boot-2',
        );
    });
});

describe('findPictureSources', () => {
    const rods = (size: number, black = false) =>
        planImageJobs(items, ['rod', 'boot'], style, 2, size).map((job) =>
            job.kind === 'rod' && job.seed === 2 ? { ...job, black } : job,
        );
    const runs = [
        {
            folder: '2026-01-02_10-00-00-inkWash',
            run: { style: 'inkWash', size: 512, jobs: rods(512) },
        },
        { folder: '2026-01-01_10-00-00-inkWash', run: { style: 'inkWash', jobs: rods(512) } },
        {
            folder: '2026-01-03_10-00-00-inkWash',
            run: { style: 'inkWash', size: 768, jobs: rods(768) },
        },
        {
            folder: '2026-01-04_10-00-00-klein',
            run: { style: 'klein', size: 512, jobs: rods(512) },
        },
        {
            folder: '2026-01-05_10-00-00-inkWash',
            run: { style: 'inkWash', size: 512, jobs: rods(512, true) },
        },
    ];

    it('finds the seed in runs of its style and size, newest first, also when only jobs have the size', () => {
        expect(findPictureSources(runs, 'rod', { style: 'inkWash', seed: 1, size: 512 })).toEqual([
            { folder: '2026-01-05_10-00-00-inkWash', cutout: 'rod-1.webp' },
            { folder: '2026-01-02_10-00-00-inkWash', cutout: 'rod-1.webp' },
            { folder: '2026-01-01_10-00-00-inkWash', cutout: 'rod-1.webp' },
        ]);
    });

    it('tells the seeds of the PC from those of this machine', () => {
        const onPc = {
            folder: '2026-01-06_10-00-00-inkWash',
            run: { style: 'inkWash', size: 512, on: 'pc' as const, jobs: rods(512) },
        };
        const find = (seed: PictureSeed) =>
            findPictureSources([...runs, onPc], 'boot', { style: 'inkWash', seed, size: 512 }).map(
                ({ folder }) => folder,
            );
        expect(find({ pc: 1 })).toEqual([onPc.folder]);
        expect(find({ pc: 3 })).toEqual([]);
        expect(find(1)).not.toContain(onPc.folder);
        expect(find(1)).toHaveLength(3);
    });

    it('takes the default size when the item gives none', () => {
        expect(findPictureSources(runs, 'boot', { style: 'inkWash', seed: 2 })).toEqual([
            { folder: '2026-01-03_10-00-00-inkWash', cutout: 'boot-2.webp' },
        ]);
    });

    it('leaves out pictures that came out black, and finds none of a seed no run has', () => {
        expect(findPictureSources(runs, 'rod', { style: 'inkWash', seed: 2, size: 512 })).toEqual([
            { folder: '2026-01-02_10-00-00-inkWash', cutout: 'rod-2.webp' },
            { folder: '2026-01-01_10-00-00-inkWash', cutout: 'rod-2.webp' },
        ]);
        expect(findPictureSources(runs, 'rod', { style: 'inkWash', seed: 3, size: 512 })).toEqual(
            [],
        );
    });
});

it('asks for the same view of everything in a slot, before what the item is', () => {
    const glove = { ...makeItem(['#'], 'A glove.'), wornOn: 'hands' };
    const mitten = { ...makeItem(['#'], 'A mitten.'), wornOn: 'hands' };
    const [before = ''] = getImagePrompt(glove, style).split('A glove.');
    expect(before).toContain('from the front');
    expect(getImagePrompt(mitten, style)).toBe(`${before}A mitten. Alone.`);
    expect(getImagePrompt(makeItem(['#'], 'A coin.'), style)).toBe('Painted. A coin. Alone.');
});
