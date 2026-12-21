// What `npm run images` asks of the image model: which items, and for each item and seed the prompt
// and the size. An item's `image.alt` is the subject of the prompt, and its style adds the rest. Pure functions, so that the script only reads arguments and writes files.
import type { ItemDef } from '../src/sim/items.ts';
import { getCells, getSize } from '../src/sim/items.ts';
import type { ImageStyle } from './imageStyles.ts';

/** Image models work in blocks of this many pixels, and round other sizes down. */
const BLOCK = 16;
/**
 * The long side of an image in pixels, when `--size` isn't given. Items are shown a few cells large,
 * so more is lost anyway, and a megapixel took twice as long.
 */
export const DEFAULT_IMAGE_SIZE = 768;

/** One image to generate, as the Python worker reads it. Paths are relative to the run's folder. */
export interface ImageJob {
    kind: string;
    name: string;
    seed: number;
    prompt: string;
    width: number;
    height: number;
    /** The box around the item's shape, in bag cells. The cut-out gets the same aspect. */
    cells: { width: number; height: number };
    raw: string;
    cutout: string;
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

/** The whole prompt: the style's around the item's `alt`, and its outfit's look before that. */
export function getImagePrompt(def: ItemDef, style: ImageStyle): string {
    if (!def.image) throw new Error(`No image alt for ${def.name}`);
    const { look, alt } = def.image;
    return [style.prefix, look, alt, style.suffix].filter(Boolean).join(' ');
}

/** The folder of a run, such as `2026-12-21_14-03-12-klein`, in local time like the reports. */
export function nameImageRun(date: Date, style: string): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const time = `${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
    return `${day}_${time}-${style}`;
}

/** Every image of a run: each item with each seed, from 1 up, so that styles can be compared. */
export function planImageJobs(
    items: Readonly<Record<string, ItemDef>>,
    kinds: readonly string[],
    style: ImageStyle,
    seeds: number,
    longSide: number,
): ImageJob[] {
    return kinds.flatMap((kind) => {
        const def = items[kind];
        if (!def) throw new Error(`Unknown item kind: ${kind}`);
        const prompt = getImagePrompt(def, style);
        const size = getImageSize(def.shape, longSide);
        const cells = getSize(getCells(def.shape));
        return Array.from({ length: seeds }, (_, i): ImageJob => {
            const seed = i + 1;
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
    });
}

/** What a run's `run.json` says, as far as keeping one of its pictures needs. */
export interface ImageRun {
    style: string;
    /** The long side asked for. Runs before it was written have it only in their jobs. */
    size?: number;
    jobs: readonly ImageJob[];
}

/** A picture to keep: the cut-out to copy, and what its item's `image` gains, besides its `alt`. */
export interface KeptImage {
    kind: string;
    cutout: string;
    image: { style: string; seed: number; size?: number };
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
    const size = run.size ?? Math.max(job.width, job.height);
    return {
        kind: job.kind,
        cutout: job.cutout,
        image: {
            style: run.style,
            seed: job.seed,
            ...(size === DEFAULT_IMAGE_SIZE ? {} : { size }),
        },
    };
}
