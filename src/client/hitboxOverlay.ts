import type { Content } from '../sim/content.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { HITBOXES } from './bindings.ts';
import { isTyping } from './input.ts';
import type { GetScreenBounds, PickArea } from './targetFrame.ts';
import { getPickArea, isPickable } from './targetFrame.ts';

const OUTLINE = 'rgb(120 220 255 / 75%)';
const PICKED = '#ffd257';

/**
 * A debug view of where the pointer is on each monster, as `findPointedAt` sees it: their
 * `PickArea` outlined, and the one the pointer is on filled. Turned on with `?hitboxes` in the
 * address, and on and off with `HITBOXES`. On a canvas of its own, so that it shows the same with
 * every renderer.
 */
export function createHitboxOverlay(host: HTMLElement, content: Content, isOn: boolean) {
    const canvas = document.createElement('canvas');
    canvas.id = 'hitboxes';
    canvas.hidden = true;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas is not available');
    host.append(canvas);
    let scale = 1;
    const resize = () => {
        scale = Math.min(window.devicePixelRatio, 2);
        canvas.width = window.innerWidth * scale;
        canvas.height = window.innerHeight * scale;
    };
    window.addEventListener('resize', resize);
    resize();
    window.addEventListener('keydown', (event) => {
        if (event.code !== HITBOXES.code || event.repeat || isTyping(event)) return;
        isOn = !isOn;
        event.preventDefault();
    });

    const draw = ({ left, top, right, bottom, middle }: PickArea, isPicked: boolean) => {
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
        get isOn() {
            return isOn;
        },
        /** Cheap to call every frame, and free while it is off. */
        show(
            player: Actor,
            actors: readonly Actor[],
            picked: Actor | undefined,
            toScreen: (ground: Vec2, height: number) => Vec2,
            getBounds?: GetScreenBounds,
        ): void {
            if (canvas.hidden !== !isOn) canvas.hidden = !isOn;
            if (!isOn) return;
            context.clearRect(0, 0, canvas.width, canvas.height);
            for (const actor of actors)
                if (isPickable(content, player, actor))
                    draw(getPickArea(content, actor, toScreen, getBounds), actor.id === picked?.id);
        },
    };
}
