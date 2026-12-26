// What `npm run concepts` asks of the image model: for each picture described in a file, its whole
// prompt, its size and its seeds. Pure functions, so that the script only reads and writes files.
import type { ImageStyle } from './imageStyles.ts';
import type { DrawJob } from './itemImageJobs.ts';
import { BLOCK, REDRAWS } from './itemImageJobs.ts';

/** The descriptions in a file, by place and then by picture. */
export type ScenePrompts = Readonly<Record<string, PlacePrompts>>;

export interface PlacePrompts {
    /** What all pictures of the place share, such as its colours and light. Goes before each. */
    look: string;
    /** What each picture shows, by its name, such as `overview` or `boss`. */
    pictures: Readonly<Record<string, string>>;
}

export interface SceneSize {
    width: number;
    height: number;
}

/** Reads a size such as `1280x720`, whose sides the model takes in whole blocks. */
export function parseSceneSize(text: string): SceneSize {
    const [, width, height] = /^(\d+)x(\d+)$/.exec(text) ?? [];
    const size = { width: Number(width), height: Number(height) };
    const fits = (side: number) => side > 0 && side % BLOCK === 0;
    if (!fits(size.width) || !fits(size.height)) {
        throw new Error(`--size takes two multiples of ${BLOCK}, such as 1280x720, not ${text}.`);
    }
    return size;
}

/** Every picture in the file, named `<place>-<picture>`, with the look and what it shows. */
function listScenes(prompts: ScenePrompts): Map<string, string> {
    return new Map(
        Object.entries(prompts).flatMap(([place, { look, pictures }]) =>
            Object.entries(pictures).map(([picture, shows]): [string, string] => [
                `${place}-${picture}`,
                `${look} ${shows}`,
            ]),
        ),
    );
}

/**
 * The pictures to draw, in the file's order: all of them, or those named, as a whole place or as
 * `<place>-<picture>`. A name that isn't there is an error, so a typo doesn't go unseen.
 */
export function pickScenes(prompts: ScenePrompts, names: readonly string[]): string[] {
    const scenes = [...listScenes(prompts).keys()];
    if (names.length === 0) return scenes;
    const isNamed = (scene: string, name: string) => scene === name || scene.startsWith(`${name}-`);
    const unknown = names.filter((name) => !scenes.some((scene) => isNamed(scene, name)));
    if (unknown.length > 0) throw new Error(`Not in the file: ${unknown.join(', ')}`);
    return scenes.filter((scene) => names.some((name) => isNamed(scene, name)));
}

/**
 * Every image of a run: each scene once per round of seeds, so that a run that ends early has a first
 * version of as many as it could. `spares` are what the worker draws instead of black ones.
 */
export function planSceneJobs(
    prompts: ScenePrompts,
    scenes: readonly string[],
    style: ImageStyle,
    size: SceneSize,
    seeds: number,
    firstSeed: number,
): { jobs: DrawJob[]; spares: DrawJob[] } {
    const described = listScenes(prompts);
    const planRounds = (first: number, count: number) =>
        Array.from({ length: count }, (_, i) => first + i).flatMap((seed) =>
            scenes.map((kind): DrawJob => {
                const shows = described.get(kind);
                if (shows === undefined) throw new Error(`Not in the file: ${kind}`);
                const prompt = [style.prefix, shows, style.suffix].join(' ');
                return { kind, seed, prompt, ...size, raw: `${kind}-${seed}.png` };
            }),
        );
    return {
        jobs: planRounds(firstSeed, seeds),
        spares: planRounds(firstSeed + seeds, REDRAWS),
    };
}
