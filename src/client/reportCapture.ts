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
    return capturePage(leaveOut, scene).then(
        (image): ScreenCapture => ({ image, capture: 'composite' }),
        (error: unknown): ScreenCapture => {
            console.warn('The report shows the game without the page:', error);
            return { image: scene, capture: 'plain', captureError: String(error) };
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

/** The `data-` attribute by which the copy of an element is found, see `noteDifferences`. */
const NOTED = 'noted';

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
    scene?: string,
): Promise<string> {
    const canvases = [...document.querySelectorAll('canvas')].filter((canvas) =>
        canvas.checkVisibility(),
    );
    const pictures = canvases.map((canvas) =>
        scene === undefined || canvas.dataset[SCENE_CANVAS] === undefined
            ? canvas.toDataURL()
            : scene,
    );
    const differences = noteDifferences();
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
            const cssText = await fonts;
            const copy = await domToForeignObjectSvg(document.body, {
                width,
                height,
                timeout: RESOURCE_TIMEOUT_MS,
                // Its margins are left out of the copy, which would then have the default ones.
                style: { margin: '0' },
                font: cssText === '' ? false : { cssText },
                features: { restoreScrollPosition: true },
                onCloneEachNode: (copied) => differences.mend(copied),
                filter: (node) => !(node instanceof Element && leaveOut(node)),
            });
            return await drawCopy(copy, width * scale, height * scale);
        } finally {
            for (const canvas of canvases) Reflect.deleteProperty(canvas, 'toDataURL');
            differences.forget();
        }
    };
    const timeout = new Promise<never>((_, reject) =>
        setTimeout(
            () => reject(new Error(`Timed out after ${PAGE_TIMEOUT_MS} ms`)),
            PAGE_TIMEOUT_MS,
        ),
    );
    return Promise.race([draw(), timeout]);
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
