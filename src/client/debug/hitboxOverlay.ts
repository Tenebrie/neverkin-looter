import { HITBOXES } from '../bindings.ts';
import { isTyping } from '../input.ts';
import type { OverlayPen } from './overlayCanvas.ts';
import { createOverlayCanvas } from './overlayCanvas.ts';
import type { PickArea } from '../targetFrame.ts';

const OUTLINE = 'rgb(120 220 255 / 75%)';
const PICKED = '#ffd257';

/**
 * A debug view of where the pointer is on each opponent, and on everyone who can be talked to: their
 * areas outlined, and the one the pointer is on filled. Turned on with `?hitboxes` in the address, and on
 * and off with `HITBOXES` or `debug hitbox`. On a canvas of its own, so that it shows the same with every
 * renderer.
 */
export function createHitboxOverlay(host: HTMLElement, isOn: boolean) {
    const overlay = createOverlayCanvas(host, 'hitboxes');
    const toggle = () => {
        isOn = !isOn;
    };
    window.addEventListener('keydown', (event) => {
        if (event.code !== HITBOXES.code || event.repeat || isTyping(event)) return;
        toggle();
        event.preventDefault();
    });

    const draw = (
        { context, scale }: OverlayPen,
        { left, top, right, bottom, middle }: PickArea,
        isPicked: boolean,
    ) => {
        const [x, y] = [left * scale, top * scale];
        const [width, height] = [(right - left) * scale, (bottom - top) * scale];
        if (isPicked) {
            context.fillStyle = 'rgb(255 210 87 / 18%)';
            context.fillRect(x, y, width, height);
        }
        context.strokeStyle = isPicked ? PICKED : OUTLINE;
        context.lineWidth = (isPicked ? 2 : 1) * scale;
        context.strokeRect(x, y, width, height);
        // Where it is measured from, when the pointer is on several.
        context.fillStyle = context.strokeStyle;
        context.fillRect(
            middle.x * scale - 2 * scale,
            middle.y * scale - 2 * scale,
            4 * scale,
            4 * scale,
        );
    };

    return {
        shows: 'where a click picks each enemy and person, as F9 does',
        toggle,
        get isOn() {
            return isOn;
        },
        /** Cheap to call every frame, as the areas are only listed while it is on. */
        show(listAreas: () => readonly { area: PickArea; isPicked: boolean }[]): void {
            const pen = overlay.begin(isOn);
            if (!pen) return;
            for (const { area, isPicked } of listAreas()) draw(pen, area, isPicked);
        },
    };
}
