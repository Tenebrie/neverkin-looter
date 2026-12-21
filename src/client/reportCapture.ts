import { getItemDef } from '../sim/items.ts';
import type { Content } from '../sim/content.ts';
import type { Actor } from '../sim/world.ts';
import { JPEG_QUALITY, SCENE_CANVAS } from './render/frameCapture.ts';

/** How long the page may take to become a picture, before the report makes do with the game alone. */
const PAGE_TIMEOUT_MS = 8000;

/**
 * What the player sees, for a report: `scene`, the renderer's last frame as a JPEG data URL, with the
 * page on top of it, such as panels, tooltips and the other canvases. Call it right after that frame
 * was drawn, before the browser shows it: canvases drawn on the GPU may be cleared then, so they
 * are copied at once. The rest is drawn from a copy of the page through SVG, which takes a moment.
 * `leaveOut` says which elements are not part of the picture, such as the box the note is written
 * in. Resolves with `scene` alone if the page can't be drawn.
 */
export function captureScreen(scene: string, leaveOut: (element: Element) => boolean) {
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
            // Only once someone reports, as it is needed for nothing else.
            const { domToJpeg } = await import('modern-screenshot');
            return await domToJpeg(document.body, {
                scale: Math.min(window.devicePixelRatio, 2),
                quality: JPEG_QUALITY,
                // Its margins are left out of the copy, which would then have the default ones.
                style: { margin: '0' },
                // Fonts are the system's own, and nothing has to be fetched for them.
                font: false,
                filter: (node) => !(node instanceof Element && leaveOut(node)),
            });
        } finally {
            for (const canvas of canvases) Reflect.deleteProperty(canvas, 'toDataURL');
        }
    };
    const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Timed out')), PAGE_TIMEOUT_MS),
    );
    return Promise.race([draw(), timeout]).catch((error: unknown) => {
        console.warn('The report shows the game without the page:', error);
        return scene;
    });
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
