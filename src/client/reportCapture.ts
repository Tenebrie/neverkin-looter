// With the page rather than once someone reports. The dev server builds a module imported later only
// when it is asked for, and hands it over through its live updates, which can stall. A report is
// needed most when something is broken.
import { domToForeignObjectSvg } from 'modern-screenshot';
import { getItemDef } from '../sim/items.ts';
import type { Content } from '../sim/content.ts';
import type { Actor } from '../sim/world.ts';
import { JPEG_QUALITY, SCENE_CANVAS } from './render/frameCapture.ts';

/** How long the page may take to become a picture, before the report makes do with the game alone. */
const PAGE_TIMEOUT_MS = 8000;
/** How long the copy of the page waits for one of its pictures, which is left out after that. */
const RESOURCE_TIMEOUT_MS = 3000;
/**
 * How often the copy is drawn, and how long apart. Firefox leaves out pictures inside the copy that it
 * hasn't decoded yet, and only starts on them when the copy is drawn.
 */
const DRAWINGS = 3;
const DRAWING_INTERVAL_MS = 100;

/**
 * A picture for a report. `composite` is the game with the page on top of it, and `plain` the game
 * alone, with `captureError` saying why the page was left out.
 */
export type ScreenCapture = { image: string } & (
    { capture: 'composite' } | { capture: 'plain'; captureError: string }
);

/**
 * What the player sees, for a report: `scene`, the renderer's last frame as a JPEG data URL, with the
 * page on top of it, such as panels, tooltips and the other canvases. Call it right after that frame
 * was drawn, before the browser shows it: canvases drawn on the GPU may be cleared then, so they
 * are copied at once. The rest is drawn from a copy of the page through SVG, which takes a moment.
 * `leaveOut` says which elements are not part of the picture, such as the box the note is written
 * in. Resolves with `scene` alone, and why, if the page can't be drawn.
 */
export function captureScreen(
    scene: string,
    leaveOut: (element: Element) => boolean,
): Promise<ScreenCapture> {
    const canvases = [...document.querySelectorAll('canvas')].filter((canvas) =>
        canvas.checkVisibility(),
    );
    const pictures = canvases.map((canvas) =>
        canvas.dataset[SCENE_CANVAS] === undefined ? canvas.toDataURL() : scene,
    );
    const draw = async () => {
        // The copy of the page asks each canvas for its picture, so it gets the one from that frame.
        for (const [index, canvas] of canvases.entries()) {
            const picture = pictures[index] ?? '';
            Object.defineProperty(canvas, 'toDataURL', {
                value: () => picture,
                configurable: true,
            });
        }
        try {
            const scale = Math.min(window.devicePixelRatio, 2);
            const { width, height } = document.body.getBoundingClientRect();
            const copy = await domToForeignObjectSvg(document.body, {
                width,
                height,
                timeout: RESOURCE_TIMEOUT_MS,
                // Its margins are left out of the copy, which would then have the default ones.
                style: { margin: '0' },
                // Fonts are the system's own, and nothing has to be fetched for them.
                font: false,
                filter: (node) => !(node instanceof Element && leaveOut(node)),
            });
            return await drawCopy(copy, width * scale, height * scale);
        } finally {
            for (const canvas of canvases) Reflect.deleteProperty(canvas, 'toDataURL');
        }
    };
    const timeout = new Promise<never>((_, reject) =>
        setTimeout(
            () => reject(new Error(`Timed out after ${PAGE_TIMEOUT_MS} ms`)),
            PAGE_TIMEOUT_MS,
        ),
    );
    return Promise.race([draw(), timeout]).then(
        (image): ScreenCapture => ({ image, capture: 'composite' }),
        (error: unknown): ScreenCapture => {
            console.warn('The report shows the game without the page:', error);
            return { image: scene, capture: 'plain', captureError: String(error) };
        },
    );
}

/**
 * Draws a copy of the page, an SVG, as a JPEG data URL. The library can do this too, but in Firefox it
 * draws again for every element with a picture or gradient, 100 ms apart, which takes longer than
 * `PAGE_TIMEOUT_MS` with a few items in the bag.
 */
async function drawCopy(copy: SVGElement, width: number, height: number): Promise<string> {
    const image = new Image();
    const source = new XMLSerializer().serializeToString(copy);
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(width);
    canvas.height = Math.floor(height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No canvas to draw the page on');
    for (let drawing = 0; drawing < DRAWINGS; drawing++) {
        if (drawing > 0) await new Promise((resolve) => setTimeout(resolve, DRAWING_INTERVAL_MS));
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
    }
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

/** What the interface showed, for a report, such as what was open and the text of tooltips. */
export function describeInterface(
    content: Content,
    state: {
        player: Actor | undefined;
        panels: Record<string, boolean>;
        pointedAt: Actor | undefined;
        lockedOn: Actor | undefined;
        hitboxes: boolean;
    },
): Record<string, unknown> {
    const { player, panels, pointedAt, lockedOn, hitboxes } = state;
    const textOf = (element: Element) => (element as HTMLElement).innerText.trim();
    const isShown = (element: Element) => element.checkVisibility({ opacityProperty: true });
    const tooltips = [...document.querySelectorAll('.tooltip:not(.explanation)')].filter(isShown);
    const explanations = [...document.querySelectorAll('#keyword-stack .explanation')];
    const held = player?.inventory?.held;
    const name = (actor: Actor | undefined) =>
        actor && { id: actor.id, kind: actor.kind, ...(actor.label && { label: actor.label }) };
    return {
        open: Object.keys(panels).filter((panel) => panels[panel]),
        ...(held && { held: getItemDef(content, held.kind).name }),
        tooltips: tooltips.map(textOf),
        explanations: explanations.map(textOf),
        ...(pointedAt && { pointedAt: name(pointedAt) }),
        ...(lockedOn && { lockedOn: name(lockedOn) }),
        hitboxes,
    };
}
