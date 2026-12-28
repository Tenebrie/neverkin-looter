// With the page rather than once someone reports. The dev server builds a module imported later only
// when it is asked for, and hands it over through its live updates, which can stall. A report is
// needed most when something is broken.
import { createContext, domToForeignObjectSvg } from 'modern-screenshot';
import { getItemDef } from '../sim/items.ts';
import type { Content } from '../sim/content.ts';
import type { Actor } from '../sim/world.ts';
import { SCENE_CANVAS } from './render/frameCapture.ts';
import { readAsUrl } from './encodePicture.ts';
import { createPictureEncoder } from './pictureEncoder.ts';
import { createTimeSlices } from './timeSlices.ts';

const JPEG = { type: 'image/jpeg', quality: 0.85 };
/** For what can be seen through. Browsers without it make it a PNG, which is several times as large. */
const WEBP = { type: 'image/webp', quality: 0.9 };

/** Started with the page, for the same reason as above. */
const encode = createPictureEncoder();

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
 * A picture for a report, as a JPEG data URL. `composite` is the game with the page on top of it, and `plain` the game
 * alone, with `captureError` saying why the page was left out.
 */
export type ScreenCapture = { image: string } & (
    { capture: 'composite' } | { capture: 'plain'; captureError: string }
);

/**
 * What the player sees, for a report: `scene`, the renderer's last frame, with the
 * page on top of it, such as panels, tooltips and the other canvases. Call it right after that frame
 * was drawn, before the browser shows it: canvases drawn on the GPU may be cleared then, so they
 * are copied at once. The rest is drawn from a copy of the page through SVG, a little at a time, so that the
 * game goes on smoothly.
 * `leaveOut` says which elements are not part of the picture, such as the box the note is written
 * in. Resolves with `scene` alone, and why, if the page can't be drawn.
 */
export function captureScreen(
    scene: ImageBitmap,
    leaveOut: (element: Element) => boolean,
): Promise<ScreenCapture> {
    return capturePage(leaveOut, scene).then(
        (image): ScreenCapture => ({ image, capture: 'composite' }),
        async (error: unknown): Promise<ScreenCapture> => {
            console.warn('The report shows the game without the page:', error);
            const image = await encode(scene, JPEG);
            return { image, capture: 'plain', captureError: String(error) };
        },
    );
}

/**
 * The page's own fonts, with what is in their files, as the copy of the page can't fetch anything. Read
 * at once, for the same reason as above. Without them, the copy has the system's.
 */
const fonts = readFonts();

async function readFonts(): Promise<string> {
    const listFaces = (rules: CSSRuleList): CSSFontFaceRule[] =>
        [...rules].flatMap((rule) => {
            if (rule instanceof CSSFontFaceRule) return [rule];
            return rule instanceof CSSGroupingRule ? listFaces(rule.cssRules) : [];
        });
    const embed = async ({ cssText }: CSSFontFaceRule) => {
        const [match, url] = /url\("?([^")]+)"?\)/.exec(cssText) ?? [];
        if (match === undefined || url === undefined) return '';
        const signal = AbortSignal.timeout(PAGE_TIMEOUT_MS);
        const bytes = new Uint8Array(await (await fetch(url, { signal })).arrayBuffer());
        return cssText.replace(match, `url("data:font/woff2;base64,${toBase64(bytes)}")`);
    };
    const faces = [...document.styleSheets].flatMap(({ cssRules }) => listFaces(cssRules));
    const embedded = await Promise.all(faces.map((face) => embed(face).catch(() => '')));
    return embedded.join('\n');
}

const toBase64 = (bytes: Uint8Array): string =>
    btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));

/** Whether it takes no part in the page, such as a closed panel. Copying those would take most of the time. */
const isGone = (element: Element): boolean =>
    element instanceof HTMLElement && getComputedStyle(element).display === 'none';

/** What a canvas shows right now, as a data URL. */
async function copyCanvas(canvas: HTMLCanvasElement): Promise<string> {
    if (canvas.width === 0 || canvas.height === 0) return '';
    return encode(await createImageBitmap(canvas), WEBP);
}

/**
 * Stands in the copy of the page for the picture of a canvas, by its number, while that is being encoded, and
 * for good if it can't be seen.
 */
const PLACEHOLDER = 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=#';

/** The `data-` attribute by which the copy of an element is found, see `noteDifferences`. */
const NOTED = 'noted';

/**
 * Opens an empty page, where the library looks up how elements are without our styles. Its own would only finish
 * loading while the copy is made, and be another page from then on.
 */
function openSandbox(): Promise<HTMLIFrameElement> {
    const sandbox = document.createElement('iframe');
    sandbox.srcdoc = '<!DOCTYPE html><meta charset="UTF-8"><title></title><body>';
    sandbox.width = sandbox.height = '0';
    Object.assign(sandbox.style, { position: 'fixed', visibility: 'hidden', border: '0' });
    const loaded = new Promise<HTMLIFrameElement>((resolve) =>
        sandbox.addEventListener('load', () => resolve(sandbox), { once: true }),
    );
    document.body.append(sandbox);
    return loaded;
}

/**
 * Notes now what a copy of the page would show otherwise: what was typed or chosen since, the colour of
 * placeholders, and headings that stick to the edge of something scrolled, which the copy only moves.
 * `mend` makes the copy of each element like the element itself, and `forget` takes the notes off.
 */
function noteDifferences() {
    type Mend = (copied: HTMLElement) => void;
    const noted = new Map<HTMLElement, Mend[]>();
    const note = (element: HTMLElement, mend: Mend) =>
        noted.set(element, [...(noted.get(element) ?? []), mend]);
    for (const field of document.querySelectorAll('input, textarea, option')) {
        if (field instanceof HTMLOptionElement) {
            if (field.selected) note(field, (copied) => copied.setAttribute('selected', ''));
        } else if (field instanceof HTMLInputElement && field.checked)
            note(field, (copied) => copied.setAttribute('checked', ''));
        else if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
            const { value } = field;
            const { color } = getComputedStyle(field, '::placeholder');
            note(field, (copied) => {
                if (value === '') copied.style.setProperty('-webkit-text-fill-color', color);
                else if (copied instanceof HTMLTextAreaElement) copied.textContent = value;
            });
        }
    }
    const scrolled = [...document.querySelectorAll('*')].filter(({ scrollTop }) => scrollTop > 0);
    const sticky = scrolled
        .flatMap((host) => [...host.querySelectorAll<HTMLElement>('*')])
        .filter((element) => getComputedStyle(element).position === 'sticky');
    for (const element of sticky) {
        const { top } = element.getBoundingClientRect();
        // Nothing is drawn before it is back.
        const { position } = element.style;
        element.style.position = 'static';
        const offset = top - element.getBoundingClientRect().top;
        element.style.position = position;
        note(element, (copied) => (copied.style.transform = `translateY(${offset}px)`));
    }
    // What is moved needs no scrollbar, which would take room that it doesn't take on the page.
    for (const host of scrolled)
        if (host instanceof HTMLElement) note(host, (copied) => (copied.style.overflow = 'hidden'));
    const mends = [...noted.values()];
    for (const [index, element] of [...noted.keys()].entries()) element.dataset[NOTED] = `${index}`;
    return {
        mend(copied: Node): void {
            if (!(copied instanceof HTMLElement)) return;
            for (const mend of mends[Number(copied.dataset[NOTED])] ?? []) mend(copied);
        },
        forget(): void {
            for (const element of noted.keys()) Reflect.deleteProperty(element.dataset, NOTED);
        },
    };
}

/**
 * A picture of the whole page as a JPEG data URL, see `captureScreen`. `scene` takes the place of the
 * renderer's canvas, if there is one. Rejects if the page can't be drawn.
 */
export function capturePage(
    leaveOut: (element: Element) => boolean,
    scene?: ImageBitmap,
): Promise<string> {
    const isScene = (element: Element) =>
        scene !== undefined &&
        element instanceof HTMLCanvasElement &&
        element.dataset[SCENE_CANVAS] !== undefined;
    const canvases = [...document.querySelectorAll('canvas')].filter(
        (canvas) => !isScene(canvas) && canvas.checkVisibility(),
    );
    const copies = Promise.all(canvases.map(copyCanvas));
    const differences = noteDifferences();
    const opened = openSandbox();
    const slices = createTimeSlices();
    let isTooLate = false;
    const draw = async () => {
        try {
            const [cssText, sandbox] = await Promise.all([fonts, opened]);
            // The copy of the page asks each canvas for its picture, which is still on its way.
            for (const canvas of document.querySelectorAll('canvas'))
                Object.defineProperty(canvas, 'toDataURL', {
                    value: () => `${PLACEHOLDER}${canvases.indexOf(canvas)}`,
                    configurable: true,
                });
            const placed: { image: HTMLImageElement; index: number }[] = [];
            const scale = Math.min(window.devicePixelRatio, 2);
            const { width, height } = document.body.getBoundingClientRect();
            const context = await createContext(document.body, {
                width,
                height,
                timeout: RESOURCE_TIMEOUT_MS,
                // Its margins are left out of the copy, which would then have the default ones. The scene is
                // under it, and would be hidden by its background.
                style: { margin: '0', ...(scene && { background: 'none' }) },
                font: cssText === '' ? false : { cssText },
                features: { restoreScrollPosition: true },
                onCloneEachNode: (copied) => {
                    if (isTooLate) throw new Error('Nobody waits for it any more');
                    differences.mend(copied);
                    if (copied instanceof HTMLImageElement && copied.src.startsWith(PLACEHOLDER))
                        placed.push({
                            image: copied,
                            index: Number(copied.src.slice(PLACEHOLDER.length)),
                        });
                    return slices.rest();
                },
                filter: (node) =>
                    !(
                        node instanceof Element &&
                        (node === sandbox || leaveOut(node) || isScene(node) || isGone(node))
                    ),
            });
            context.sandbox = sandbox;
            const copy = await domToForeignObjectSvg(context);
            const pictures = await copies;
            for (const { image, index } of placed) image.src = pictures[index] || PLACEHOLDER;
            return await drawCopy(copy, width * scale, height * scale, scene);
        } finally {
            for (const canvas of document.querySelectorAll('canvas'))
                Reflect.deleteProperty(canvas, 'toDataURL');
            differences.forget();
            void opened.then((sandbox) => sandbox.remove());
        }
    };
    const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => {
            isTooLate = true;
            reject(new Error(`Timed out after ${PAGE_TIMEOUT_MS} ms`));
        }, PAGE_TIMEOUT_MS),
    );
    return Promise.race([draw(), timeout]);
}

/**
 * Draws a copy of the page, an SVG, over the scene, as a JPEG data URL. The library can do this too, but in
 * Firefox it draws again for every element with a picture or gradient, 100 ms apart, which takes longer than
 * `PAGE_TIMEOUT_MS` with a few items in the bag.
 */
async function drawCopy(
    copy: SVGElement,
    width: number,
    height: number,
    scene: ImageBitmap | undefined,
): Promise<string> {
    const image = new Image();
    const source = new XMLSerializer().serializeToString(copy);
    // A data URL, as browsers don't let a canvas be read that shows a page from any other.
    image.src = await readAsUrl(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
    await image.decode();
    const canvas = new OffscreenCanvas(Math.floor(width), Math.floor(height));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No canvas to draw the page on');
    for (let drawing = 0; drawing < DRAWINGS; drawing++) {
        if (drawing > 0) await new Promise((resolve) => setTimeout(resolve, DRAWING_INTERVAL_MS));
        context.clearRect(0, 0, canvas.width, canvas.height);
        if (scene) context.drawImage(scene, 0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
    }
    return encode(canvas.transferToImageBitmap(), JPEG);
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
