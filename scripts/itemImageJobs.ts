// What `npm run images` asks of the image model: which items, and for each item and seed the prompt
// and the size. An item's `image.alt` is the subject of the prompt, and its style adds the rest.
// Also what a run's `run.json` says afterwards: which images came out black, and the memory around
// each. Pure functions, so that the script only reads arguments and writes files.
import type { ItemDef, PictureSeed } from '../src/sim/items.ts';
import { getCells, getSize } from '../src/sim/items.ts';
import type { ImageStyle } from './imageStyles.ts';
import { getImageView } from './itemImageViews.ts';

/** Image models work in blocks of this many pixels, and round other sizes down. */
export const BLOCK = 16;
/**
 * The long side of an image in pixels, when `--size` isn't given. Items are shown a few cells large,
 * so more is lost anyway, and a megapixel took twice as long.
 */
export const DEFAULT_IMAGE_SIZE = 768;

/**
 * How often an item or scene is drawn again when its image comes out black, each time with a new seed. The
 * model sometimes returns an all-black image, of NaN pixels.
 */
export const REDRAWS = 2;

/** How the worker finished a cut-out, besides trimming it. */
export interface Finish {
    /** How bright its opaque pixels were on average, from 0 to 1, before it was lifted. */
    brightness: number;
    /** How strongly it was lifted for being dark, 0 if it wasn't. */
    lift: number;
}

/** Free memory and swap used, in GB, as the worker measured them. */
export interface MemoryReading {
    free: number;
    swap: number;
}

/** One image to generate, as the Python worker reads it. Paths are relative to the run's folder. */
export interface DrawJob {
    kind: string;
    seed: number;
    prompt: string;
    width: number;
    height: number;
    raw: string;
}

/** What the worker adds to a job once it has drawn it. */
export interface DrawnJob {
    /** Whether it came out black or broken, so that it was drawn again with another seed. */
    black?: boolean;
    /** Whether the model warned of invalid values, of NaN pixels, while drawing it. */
    nanWarning?: boolean;
    memory?: { before: MemoryReading; after: MemoryReading };
}

/** An image of an item, which the worker also cuts out, unless it came out black. */
export interface ImageJob extends DrawJob, DrawnJob {
    name: string;
    /** The box around the item's shape, in bag cells, as large as the sheet shows it. */
    cells: { width: number; height: number };
    cutout: string;
    finish?: Finish;
}

/**
 * The items to draw, in the order asked: those named, or with none named, every item that has an
 * image `alt`. Naming one that is unknown or has none is an error, so a typo doesn't go unseen.
 */
export function pickImageItems(
    items: Readonly<Record<string, ItemDef>>,
    kinds: readonly string[],
): string[] {
    if (kinds.length === 0) return Object.keys(items).filter((kind) => items[kind]?.image);
    const unknown = kinds.filter((kind) => !items[kind]);
    if (unknown.length > 0) throw new Error(`Unknown item kinds: ${unknown.join(', ')}`);
    const undescribed = kinds.filter((kind) => !items[kind]?.image);
    if (undescribed.length > 0) throw new Error(`No image alt for ${undescribed.join(', ')}`);
    return [...kinds];
}

/**
 * The size of an image with the aspect of a shape's box, whose long side is about this many pixels,
 * in whole blocks.
 */
export function getImageSize(
    shape: readonly string[],
    longSide: number,
): { width: number; height: number } {
    const cells = getSize(getCells(shape));
    const long = Math.max(cells.width, cells.height);
    const toBlocks = (cellCount: number) =>
        Math.max(BLOCK, Math.floor((longSide * cellCount) / long / BLOCK) * BLOCK);
    return { width: toBlocks(cells.width), height: toBlocks(cells.height) };
}

/** The whole prompt: the style's around the item's `alt`, and its slot's view and its outfit's look before that. */
export function getImagePrompt(def: ItemDef, style: ImageStyle): string {
    if (!def.image) throw new Error(`No image alt for ${def.name}`);
    const { look, alt } = def.image;
    const view = getImageView(def.wornOn);
    return [style.prefix, view, look, alt, style.suffix].filter(Boolean).join(' ');
}

/** The folder of a run, such as `2026-12-21_14-03-12-klein`, in local time like the reports. */
export function nameImageRun(date: Date, style: string): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const time = `${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
    return `${day}_${time}-${style}`;
}

/**
 * Every image of a run: each item with each seed, counting from `firstSeed`, so that styles can be
 * compared. The same seed and prompt give the same picture, so a redraw starts past the seeds used.
 */
export function planImageJobs(
    items: Readonly<Record<string, ItemDef>>,
    kinds: readonly string[],
    style: ImageStyle,
    seeds: number,
    longSide: number,
    firstSeed = 1,
): ImageJob[] {
    return kinds.flatMap((kind) => planSeeds(items, kind, style, longSide, firstSeed, seeds));
}

/**
 * The images that the worker draws instead of black ones: for each item `REDRAWS` more, with the
 * seeds after the last one planned, used in order.
 */
export function planSpareJobs(
    items: Readonly<Record<string, ItemDef>>,
    kinds: readonly string[],
    style: ImageStyle,
    seeds: number,
    longSide: number,
    firstSeed = 1,
): ImageJob[] {
    return kinds.flatMap((kind) =>
        planSeeds(items, kind, style, longSide, firstSeed + seeds, REDRAWS),
    );
}

function planSeeds(
    items: Readonly<Record<string, ItemDef>>,
    kind: string,
    style: ImageStyle,
    longSide: number,
    firstSeed: number,
    count: number,
): ImageJob[] {
    const def = items[kind];
    if (!def) throw new Error(`Unknown item kind: ${kind}`);
    const prompt = getImagePrompt(def, style);
    const size = getImageSize(def.shape, longSide);
    const cells = getSize(getCells(def.shape));
    return Array.from({ length: count }, (_, i): ImageJob => {
        const seed = firstSeed + i;
        return {
            kind,
            name: def.name,
            seed,
            prompt,
            ...size,
            cells,
            raw: `${kind}-${seed}.png`,
            cutout: `${kind}-${seed}.webp`,
        };
    });
}

/**
 * One line on how a run went: which images came out black, which items have no good picture, the
 * least free memory and the most swap seen. Nothing when no image has been drawn.
 */
export function summarizeImageRun(
    jobs: readonly (Pick<DrawJob, 'kind' | 'seed'> & DrawnJob)[],
): string | undefined {
    const drawn = jobs.filter((job) => job.memory);
    if (drawn.length === 0) return undefined;
    const kinds = [...new Set(drawn.map(({ kind }) => kind))];
    const blackSeeds = (kind: string) =>
        drawn.filter((job) => job.kind === kind && job.black).map(({ seed }) => seed);
    const black = kinds.flatMap((kind) => {
        const seeds = blackSeeds(kind);
        if (seeds.length === 0) return [];
        return [`${kind} seed${seeds.length > 1 ? 's' : ''} ${joinWords(seeds.map(String))}`];
    });
    const missing = kinds.filter((kind) => drawn.every((job) => job.kind !== kind || job.black));
    const readings = drawn.flatMap(({ memory }) => (memory ? [memory.before, memory.after] : []));
    const free = Math.min(...readings.map((reading) => reading.free));
    const swap = Math.max(...readings.map((reading) => reading.swap));
    return [
        black.length === 0 ? 'No black images.' : `Black: ${joinWords(black)}.`,
        missing.length === 0 ? '' : `No good picture of ${joinWords(missing)}.`,
        `Least free memory ${free.toFixed(1)} GB, most swap used ${swap.toFixed(1)} GB.`,
    ]
        .filter(Boolean)
        .join(' ');
}

/** `a`, `a and b`, `a, b and c`. */
function joinWords(words: readonly string[]): string {
    return words.length < 2
        ? words.join('')
        : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** What a run's `run.json` says, as far as keeping one of its pictures needs. */
export interface ImageRun {
    style: string;
    /** The long side asked for. Runs before it was written have it only in their jobs. */
    size?: number;
    /** Where it was drawn, if not on this machine. */
    on?: 'pc';
    jobs: readonly ImageJob[];
}

/** The seed of a run's picture as its item has it, which says where it was drawn. */
const getPictureSeed = ({ on }: ImageRun, seed: number): PictureSeed =>
    on === 'pc' ? { pc: seed } : seed;

/** Whether two seeds give the same picture: the same number, on the same computer. */
const isSameSeed = (a: PictureSeed, b: PictureSeed | undefined): boolean =>
    typeof a === 'object' && typeof b === 'object' ? a.pc === b.pc : a === b;

/** A picture to keep: the cut-out to copy, and what its item's `image` gains, besides its `alt`. */
export interface KeptImage {
    kind: string;
    cutout: string;
    image: { style: string; seed: PictureSeed; size?: number };
}

/**
 * The picture of a run named as `<kind>-<seed>`, as its cut-out is named. `size` is left out when it
 * is the default.
 */
export function findKeptImage(run: ImageRun, name: string): KeptImage {
    const job = run.jobs.find(({ kind, seed }) => `${kind}-${seed}` === name);
    if (!job) {
        const names = run.jobs.map(({ kind, seed }) => `${kind}-${seed}`);
        throw new Error(`No ${name} in this run. It has ${names.join(', ')}`);
    }
    if (job.black) throw new Error(`${name} came out black, so it has no cut-out to keep.`);
    const size = run.size ?? Math.max(job.width, job.height);
    return {
        kind: job.kind,
        cutout: job.cutout,
        image: {
            style: run.style,
            seed: getPictureSeed(run, job.seed),
            ...(size === DEFAULT_IMAGE_SIZE ? {} : { size }),
        },
    };
}

/** A run in its folder, as `--refinish` reads them from `logs/images`. */
export interface ImageRunFolder {
    /** Its name, which starts with the date and time it was made, so that the newest sorts last. */
    folder: string;
    run: ImageRun;
}

/**
 * The cut-outs that an item's kept picture may have been copied from, newest run first: those of
 * its kind and seed that didn't come out black, in runs of its style and size on the computer it was drawn on. Runs can repeat a
 * seed, such as when its alt was rewritten, and the newest is the one usually kept.
 */
export function findPictureSources(
    runs: readonly ImageRunFolder[],
    kind: string,
    image: { style?: string; seed?: PictureSeed; size?: number },
): { folder: string; cutout: string }[] {
    const size = image.size ?? DEFAULT_IMAGE_SIZE;
    return [...runs]
        .sort((a, b) => b.folder.localeCompare(a.folder))
        .flatMap(({ folder, run }) => {
            if (run.style !== image.style) return [];
            const isIt = (j: ImageJob) =>
                j.kind === kind && isSameSeed(getPictureSeed(run, j.seed), image.seed) && !j.black;
            const job = run.jobs.find(isIt);
            if (!job || (run.size ?? Math.max(job.width, job.height)) !== size) return [];
            return [{ folder, cutout: job.cutout }];
        });
}
