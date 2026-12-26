// The styles that `npm run images` can draw items in, the one of `npm run concepts` for scenes, and the
// image models behind them. An item's
// `image.alt` says what the picture shows; a style says how it is drawn, and on what.
//
// Memory, which once ran out and rebooted the machine when two models loaded at once:
// - Only one run at a time, from whichever worktree. That is what keeps it from happening again: a
//   run starts whatever memory is free.
// - While it runs, the worker stops it when MLX holds more than `memory` and `MEMORY_MARGIN`
//   together, or when the machine has less than `MEMORY_FLOOR` free, whatever takes it. MLX's own
//   memory limit doesn't stop anything: past it, allocations still succeed.
// - Between images, the worker draws the next only with `MEMORY_HEADROOM` free above the floor. It
//   waits up to `MEMORY_WAIT` for that, and otherwise ends the run, keeping what it drew. A run
//   nearer the floor once made the machine swap and hitch while the user worked.

/** GB that MLX may use beyond a model's `memory` before the run is stopped. */
export const MEMORY_MARGIN = 4;
/** GB of free memory below which a run is stopped, whatever uses it. */
export const MEMORY_FLOOR = 6;
/** GB of free memory above the floor that the next image waits for. */
export const MEMORY_HEADROOM = 2;
/** Seconds the next image waits for its headroom before the run ends. */
export const MEMORY_WAIT = 60;

/** An image model that the Python worker knows how to load, by its mflux name. */
export interface ImageModel {
    /**
     * The Hugging Face repo of its weights, already quantized, which loads as it is. Never the
     * upstream bf16 weights: Krea 2's take 33 GB, and quantizing them on load needs even more.
     */
    weights: string;
    /**
     * About how many GB of free memory a run takes: the weights, the work while drawing, the MLX
     * cache and the background remover. A run stops when MLX alone holds more than this and
     * `MEMORY_MARGIN`.
     */
    memory: number;
    /** Steps when `--steps` is not given: what the model was distilled for. */
    steps: number;
}

export const imageModels = {
    /**
     * FLUX.2 klein 4B, 8 bits and 8 GB, at most 8.7 GB in MLX while drawing. It has no prompt cache,
     * so its text encoder stays.
     */
    'flux2-klein-4b': {
        weights: 'mflux-community/flux2-klein-4b-mflux-q8',
        memory: 12,
        steps: 4,
    },
    /**
     * Krea 2 Turbo, 8 bits and 21 GB, at most 23.1 GB in MLX while encoding the prompts. The worker
     * then lets the text encoder go. At a megapixel, with the encoder kept, MLX held 30.7 GB. Runs of
     * 512 and 768 peaked at 22.8 to 22.9 GB in MLX (2026-12-21), so 24 is enough; the
     * watchdog stops anything that grows past it and its margin.
     */
    'krea-2': {
        weights: 'mflux-community/krea-2-turbo-mflux-q8',
        memory: 24,
        steps: 8,
    },
} satisfies Record<string, ImageModel>;

export type ImageModelName = keyof typeof imageModels;

export interface ImageStyle {
    model: ImageModelName;
    /** A file in `models/loras/`, and how strongly it applies. */
    lora?: { file: string; scale: number };
    /** Before the item's `alt`, such as a LoRA's trigger word. */
    prefix: string;
    /** After the item's `alt`. */
    suffix: string;
}

/**
 * Keeps the object whole, alone and easy to cut out. Light grey rather than white, so that pale
 * objects such as the thermos still stand out from it.
 */
const ALONE =
    'A single object on a plain flat light grey background, centered, the whole object visible ' +
    'with space around it. No other objects, no drop shadow, no text, no frame.';

export const imageStyles = {
    /** FLUX.2 klein on its own, as a baseline. */
    klein: {
        model: 'flux2-klein-4b',
        prefix: 'A hand-painted item for the inventory of a video game.',
        suffix: ALONE,
    },
    heroicCover: {
        model: 'krea-2',
        lora: { file: 'heroicCover.safetensors', scale: 1 },
        prefix: 'heroic cover, a narrative painterly illustration of an item.',
        suffix: ALONE,
    },
    pratium: {
        model: 'krea-2',
        lora: { file: 'pratium.safetensors', scale: 1 },
        prefix: 'Digital Painting of an item, calm and painterly.',
        suffix: ALONE,
    },
    /** Has no trigger word. */
    inkWash: {
        model: 'krea-2',
        lora: { file: 'inkWash.safetensors', scale: 1 },
        prefix: 'A stylized ink wash painting of an item.',
        suffix: ALONE,
    },
    paintFantasy: {
        model: 'krea-2',
        lora: { file: 'paintFantasy.safetensors', scale: 1 },
        prefix: 'P@IN7_F@N7@SY, a painted fantasy illustration of an item.',
        suffix: ALONE,
    },
    fantasyImpressions: {
        model: 'krea-2',
        lora: { file: 'fantasyImpressions.safetensors', scale: 1 },
        prefix: 'velnari, an impressionist fantasy painting of an item.',
        suffix: ALONE,
    },
    /** Has no trigger word. */
    fantasyOil: {
        model: 'krea-2',
        lora: { file: 'fantasyOil.safetensors', scale: 1 },
        prefix: 'A fantasy oil painting of an item.',
        suffix: ALONE,
    },
    facetedFantasy: {
        model: 'krea-2',
        lora: { file: 'facetedFantasy.safetensors', scale: 1 },
        prefix: 'rehvaro_style, a faceted fantasy illustration of an item.',
        suffix: ALONE,
    },
    dndStyle: {
        model: 'krea-2',
        lora: { file: 'dndStyle.safetensors', scale: 1 },
        prefix: 'dndstyle, a fantasy illustration of an item.',
        suffix: ALONE,
    },
} satisfies Record<string, ImageStyle>;

/** Concept art of places and monsters, in the style of the items: a whole picture, with nothing cut out. */
export const sceneStyle: ImageStyle = {
    model: 'krea-2',
    lora: imageStyles.facetedFantasy.lora,
    prefix: 'rehvaro_style, a faceted fantasy illustration, cinematic concept art for a video game.',
    suffix:
        'Stylised low-poly shapes with crisp flat facets, muted base colours, strong dramatic ' +
        'light with deep shadows, a clear composition that fills the whole wide frame.',
};
